// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Event changes proposed by an MCP assistant (#1742, lot 5a). The assistant never changes an event:
 * it stores a list of operations (sectors, shifts), revised as often as the conversation needs; the
 * organiser reviews them in the application and applies them in one transaction
 * (mcp-change-apply.ts), or rejects them. Design in docs/mcp/cadrage.md, « Lot 5 ».
 *
 * `checkProposal` is run twice with the same code: when the assistant proposes (to answer with the
 * problems or a preview, and to store the state the operations start from), and inside the apply
 * transaction, under the locks, to refuse a proposal whose starting state has moved.
 */

import { createHash } from "node:crypto"
import { z } from "zod"
import { civilDateSchema, isDayInPeriod, SHIFT_OUTSIDE_EVENT_ERROR } from "@/lib/civil-date"
import { clockSchema, SAME_TIME_ERROR } from "@/lib/shift-time"
import { shiftCapacitySchema } from "@/lib/shift-capacity-schema"
import { minVolunteersProblem } from "@/lib/staffing"
import { cappedText, notBlank } from "@/lib/text-limits-schema"
import { SHIFT_LABEL_MAX, SHIFT_ROLE_NAME_MAX } from "@/lib/text-limits"
import { SHIFT_INSTRUCTIONS_MAX } from "@/lib/shift-info"
import { COMMITTED_STATUSES } from "@/lib/registration-capacity"
import { posteKey } from "@/lib/poste-suggestions"
import { posteSectorOf } from "@/lib/poste-sector"
import { sectorName, sectorNameTaken, SECTOR_NAME_MAX } from "@/lib/sectors"
import { orgTimeZone } from "@/lib/time-zone"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

export const MCP_PROPOSAL_MAX_OPERATIONS = 100

const id = z.string().min(1).max(64)
const ref = z.string().regex(/^[A-Za-z0-9_-]{1,32}$/, "Une clé locale (ref) : lettres, chiffres, tirets, 32 caractères au plus.")
const minimum = z.number().int().min(1).max(1000).nullable()
const instructions = z.string().max(SHIFT_INSTRUCTIONS_MAX).nullable()

const shiftChanges = z.object({
  label: cappedText(SHIFT_LABEL_MAX, "Le libellé du créneau").refine(notBlank, { message: "Le libellé du créneau est obligatoire." }).optional(),
  date: civilDateSchema.optional(),
  startTime: clockSchema.optional(),
  endTime: clockSchema.optional(),
  capacity: shiftCapacitySchema.optional(),
  minVolunteers: minimum.optional(),
  waitlistEnabled: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  instructions: instructions.optional(),
}).strict()

export const proposalOperationSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("create_sector"), ref, name: z.string() }).strict(),
  z.object({ op: z.literal("rename_sector"), sectorId: id, name: z.string() }).strict(),
  z.object({
    op: z.literal("create_shift"),
    roleName: cappedText(SHIFT_ROLE_NAME_MAX, "Le nom du poste").refine(notBlank, { message: "Le nom du poste est obligatoire." }),
    label: cappedText(SHIFT_LABEL_MAX, "Le libellé du créneau").refine(notBlank, { message: "Le libellé du créneau est obligatoire." }),
    date: civilDateSchema,
    startTime: clockSchema,
    endTime: clockSchema,
    capacity: shiftCapacitySchema,
    minVolunteers: minimum.optional(),
    waitlistEnabled: z.boolean().optional(),
    requiresApproval: z.boolean().optional(),
    instructions: instructions.optional(),
    sectorId: id.optional(),
    sectorRef: ref.optional(),
  }).strict(),
  z.object({ op: z.literal("update_shift"), shiftId: id, set: shiftChanges }).strict(),
])

export const proposalOperationsSchema = z.array(proposalOperationSchema).min(1, "Aucune opération.").max(MCP_PROPOSAL_MAX_OPERATIONS, `${MCP_PROPOSAL_MAX_OPERATIONS} opérations au plus par proposition : découpez-la.`)

export type ProposalOperation = z.infer<typeof proposalOperationSchema>
export type ShiftChanges = z.infer<typeof shiftChanges>

/**
 * The state the operations start from, as the organiser reviews it: for each shift edited, the
 * fields the edit touches, its status and the number of people holding it; for each sector
 * renamed, its name; for each poste a new shift joins, its sector. Compared as a whole at apply.
 */
export type ProposalBaseline = {
  shifts: Record<string, { fields: Record<string, unknown>; status: string; committed: number | null }>
  sectors: Record<string, { name: string; archived: boolean }>
  postes: Record<string, { sectorId: string | null; exists: boolean }>
  sectorsAdopted: boolean
}

export type ProposalPreview = {
  sectorsCreated: number
  sectorsRenamed: number
  shiftsCreated: number
  shiftsEdited: number
  /** Edited shifts whose day or hours change while people hold them: they get the « créneau modifié » email if the organiser keeps it. */
  rescheduledWithPeople: { shiftId: string; label: string; date: string; people: number }[]
}

export type ProposalProblem = { index: number | null; message: string }

export type CheckedProposal =
  | { ok: false; problems: ProposalProblem[] }
  | { ok: true; operations: ProposalOperation[]; baseline: ProposalBaseline; preview: ProposalPreview }

const dayOf = (d: Date) => d.toISOString().slice(0, 10)

/** Today in the organisation's time zone, as a civil date. */
export function civilToday(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}

/** Key order fixed, so the same content gives the same text (digest, baseline comparison). */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value ?? null)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
  const obj = value as Record<string, unknown>
  return `{${Object.keys(obj).filter((k) => obj[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`
}

export function operationsDigest(operations: ProposalOperation[]): string {
  return createHash("sha256").update(stableStringify(operations)).digest("hex")
}

const EDIT_FIELDS = ["label", "date", "startTime", "endTime", "capacity", "minVolunteers", "waitlistEnabled", "requiresApproval", "instructions"] as const

/**
 * Validates the operations against the event as it is, through `db` (the organisation-scoped
 * client, or the apply transaction). Every identifier is looked up in this event of this
 * organisation; nothing is written.
 */
export async function checkProposal(db: Db, organizationId: string, eventId: string, rawOperations: unknown, now: Date): Promise<CheckedProposal> {
  const parsed = proposalOperationsSchema.safeParse(rawOperations)
  if (!parsed.success) {
    return { ok: false, problems: parsed.error.issues.slice(0, 20).map((i) => ({ index: typeof i.path[0] === "number" ? i.path[0] : null, message: `${i.path.slice(1).join(".") || "opération"} : ${i.message}` })) }
  }
  const operations = parsed.data

  const event = await db.event.findFirst({
    where: { id: eventId, organizationId },
    select: { id: true, startDate: true, endDate: true, personalDataAnonymizedAt: true, sectorsAdoptedAt: true, sectorsEnabled: true, organization: { select: { timeZone: true } } },
  })
  if (!event) return { ok: false, problems: [{ index: null, message: "Événement introuvable dans votre organisation." }] }
  if (event.personalDataAnonymizedAt) return { ok: false, problems: [{ index: null, message: "Cet événement est anonymisé : il ne peut plus changer." }] }
  if (dayOf(event.endDate) < civilToday(now, orgTimeZone(event.organization))) return { ok: false, problems: [{ index: null, message: "Cet événement est terminé : il ne peut plus changer." }] }

  const sectors: { id: string; name: string; archivedAt: Date | null }[] = await db.sector.findMany({ where: { eventId }, select: { id: true, name: true, archivedAt: true } })
  const shiftIds = [...new Set(operations.flatMap((o) => (o.op === "update_shift" ? [o.shiftId] : [])))]
  const edited: Record<string, unknown>[] = shiftIds.length
    ? await db.shift.findMany({ where: { id: { in: shiftIds }, eventId }, select: { id: true, label: true, date: true, startTime: true, endTime: true, capacity: true, minVolunteers: true, waitlistEnabled: true, requiresApproval: true, instructions: true, status: true, roleName: true } })
    : []
  const committedRows: { shiftId: string; _count: { _all: number } }[] = shiftIds.length
    ? await db.registration.groupBy({ by: ["shiftId"], where: { shiftId: { in: shiftIds }, status: { in: [...COMMITTED_STATUSES] } }, _count: { _all: true } })
    : []
  const committed = new Map(committedRows.map((r) => [r.shiftId, r._count._all]))
  const live: { roleName: string; sectorId: string | null; status: string; updatedAt: Date }[] = operations.some((o) => o.op === "create_shift")
    ? await db.shift.findMany({ where: { eventId, status: { not: "cancelled" } }, select: { roleName: true, sectorId: true, status: true, updatedAt: true } })
    : []

  const problems: ProposalProblem[] = []
  const baseline: ProposalBaseline = { shifts: {}, sectors: {}, postes: {}, sectorsAdopted: Boolean(event.sectorsAdoptedAt) }
  const preview: ProposalPreview = { sectorsCreated: 0, sectorsRenamed: 0, shiftsCreated: 0, shiftsEdited: 0, rescheduledWithPeople: [] }
  const byId = new Map(edited.map((s) => [s.id as string, s]))
  const refs = new Set<string>()
  // Names as they will be, to refuse two sectors of one name within the proposal too.
  const names = sectors.map((s) => ({ id: s.id, name: s.name, archivedAt: s.archivedAt, displayOrder: 0 }))
  const seenShifts = new Set<string>()
  const sectorsUsable = Boolean(event.sectorsAdoptedAt) || event.sectorsEnabled

  operations.forEach((o, index) => {
    const fail = (message: string) => problems.push({ index, message })
    if (o.op === "create_sector" || o.op === "rename_sector") {
      const name = sectorName(o.name)
      if (!name) return fail(`Le nom du secteur est obligatoire, ${SECTOR_NAME_MAX} caractères au plus.`)
      if (o.op === "create_sector") {
        if (!sectorsUsable) return fail("Les secteurs ne sont pas activés pour cet événement : l'organisateur les active d'abord dans les paramètres de l'événement.")
        if (refs.has(o.ref)) return fail(`La clé locale « ${o.ref} » est déjà utilisée dans cette proposition.`)
        if (sectorNameTaken(names, name)) return fail(`Un secteur s'appelle déjà « ${name} » dans cet événement.`)
        refs.add(o.ref)
        names.push({ id: `ref:${o.ref}`, name, archivedAt: null, displayOrder: 0 })
        preview.sectorsCreated++
        return
      }
      const sector = sectors.find((s) => s.id === o.sectorId)
      if (!sector) return fail("Secteur introuvable dans cet événement (voir list_sectors).")
      if (sector.archivedAt) return fail("Ce secteur est archivé : l'organisateur le rétablit d'abord.")
      if (baseline.sectors[sector.id]) return fail("Ce secteur est déjà renommé dans cette proposition.")
      const others = names.filter((n) => n.id !== sector.id)
      if (sectorNameTaken(others, name)) return fail(`Un secteur s'appelle déjà « ${name} » dans cet événement.`)
      baseline.sectors[sector.id] = { name: sector.name, archived: false }
      const own = names.find((n) => n.id === sector.id)
      if (own) own.name = name
      preview.sectorsRenamed++
      return
    }

    if (o.op === "create_shift") {
      if (o.startTime === o.endTime) return fail(SAME_TIME_ERROR)
      if (!isDayInPeriod(o.date, event.startDate, event.endDate)) return fail(SHIFT_OUTSIDE_EVENT_ERROR)
      const min = minVolunteersProblem(o.minVolunteers ?? null, o.capacity)
      if (min) return fail(min)
      if (o.sectorId && o.sectorRef) return fail("Un secteur existant (sectorId) ou créé ici (sectorRef), pas les deux.")
      if (o.sectorRef && !refs.has(o.sectorRef)) return fail(`La clé locale « ${o.sectorRef} » doit être créée par une opération create_sector placée avant.`)
      if (o.sectorId) {
        const sector = sectors.find((s) => s.id === o.sectorId)
        if (!sector) return fail("Secteur introuvable dans cet événement (voir list_sectors).")
        if (sector.archivedAt) return fail("Ce secteur est archivé.")
      }
      const key = posteKey(o.roleName)
      const exists = live.some((s) => posteKey(s.roleName) === key)
      const posteSector = exists ? posteSectorOf(live, o.roleName) : null
      baseline.postes[key] = { sectorId: posteSector, exists }
      // A poste keeps its sector (#1147): a new shift of an existing poste cannot move it.
      if (exists && (o.sectorRef || (o.sectorId && o.sectorId !== posteSector))) {
        return fail(`Le poste « ${o.roleName} » existe déjà dans un autre secteur : un nouveau créneau de ce poste reste dans son secteur. Omettez le secteur.`)
      }
      preview.shiftsCreated++
      return
    }

    // update_shift
    const shift = byId.get(o.shiftId)
    if (!shift) return fail("Créneau introuvable dans cet événement (voir list_shifts).")
    if (seenShifts.has(o.shiftId)) return fail("Ce créneau est déjà modifié par une autre opération de cette proposition.")
    seenShifts.add(o.shiftId)
    if (shift.status === "cancelled") return fail("Ce créneau est annulé.")
    const set = o.set
    if (Object.keys(set).length === 0) return fail("Rien à modifier sur ce créneau.")
    const date = set.date ?? dayOf(shift.date as Date)
    const start = set.startTime ?? (shift.startTime as string)
    const end = set.endTime ?? (shift.endTime as string)
    const capacity = set.capacity ?? (shift.capacity as number)
    const people = committed.get(o.shiftId) ?? 0
    if (set.date && !isDayInPeriod(set.date, event.startDate, event.endDate)) return fail(SHIFT_OUTSIDE_EVENT_ERROR)
    if (start === end) return fail(SAME_TIME_ERROR)
    const min = minVolunteersProblem(set.minVolunteers !== undefined ? set.minVolunteers : (shift.minVolunteers as number | null), capacity)
    if (min) return fail(min)
    if (capacity < people) return fail(`${people} personne${people > 1 ? "s tiennent" : " tient"} déjà ce créneau : les places ne peuvent pas descendre sous ce nombre.`)
    const fields: Record<string, unknown> = {}
    for (const f of EDIT_FIELDS) if (set[f] !== undefined) fields[f] = f === "date" ? dayOf(shift.date as Date) : (shift[f] ?? null)
    // Day and hours always recorded, so an edit of the label alone still notices moved hours.
    fields.date = dayOf(shift.date as Date)
    fields.startTime = shift.startTime
    fields.endTime = shift.endTime
    const moves = date !== dayOf(shift.date as Date) || start !== shift.startTime || end !== shift.endTime
    // The number of people matters only to new places or new hours: a sign-up elsewhere in the
    // meantime does not refuse an edit of the label.
    baseline.shifts[o.shiftId] = { fields, status: shift.status as string, committed: set.capacity !== undefined || moves ? people : null }
    preview.shiftsEdited++
    if (moves && people > 0) preview.rescheduledWithPeople.push({ shiftId: o.shiftId, label: shift.label as string, date: dayOf(shift.date as Date), people })
  })

  if (problems.length > 0) return { ok: false, problems }
  return { ok: true, operations, baseline, preview }
}

/** The same starting state at apply as at review, compared as text with a fixed key order. */
export function sameBaseline(a: unknown, b: unknown): boolean {
  return stableStringify(a) === stableStringify(b)
}
