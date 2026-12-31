// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Event changes proposed by an MCP assistant (#1742, lot 5). The assistant never changes an event:
 * it stores a list of operations (sectors, shifts), revised as often as the conversation needs; the
 * organiser reviews them in the application and applies them in one transaction
 * (mcp-change-apply.ts), or rejects them. Design in docs/mcp/cadrage.md, « Lot 5 ».
 *
 * Lot 5b: a proposal with no event creates one. Its first operation is `create_event` (the event's
 * own fields), then sectors and shifts of that new event; the event is created as a draft.
 *
 * Lot 5c: `create_question` adds a sign-up question, with the rules of the question editor
 * (5 at most, follow-ups one level deep, postes of the event). Existing questions are not edited.
 *
 * `checkProposal` is run twice with the same code: when the assistant proposes (to answer with the
 * problems or a preview, and to store the state the operations start from), and inside the apply
 * transaction, under the locks, to refuse a proposal whose starting state has moved.
 */

import { clockSchema } from "@/lib/shift-time-schema"
import { frenchAnswers } from "@/i18n/answers"
import { civilDateSchema } from "@/lib/civil-date-schema"
import { createHash } from "node:crypto"
import { z } from "zod"
import { isDayInPeriod, isOrderedPeriod } from "@/lib/civil-date"
import { shiftCapacitySchema } from "@/lib/shift-capacity-schema"
import { minVolunteersProblem } from "@/lib/staffing"
import { cappedText, notBlank } from "@/lib/text-limits-schema"
import { EVENT_LOCATION_MAX, EVENT_TITLE_MAX, MARKDOWN_TEXT_MAX, SHIFT_LABEL_MAX, SHIFT_ROLE_NAME_MAX } from "@/lib/text-limits"
import { cancelDeadlineSchema } from "@/lib/cancel-deadline-schema"
import { eventSlugFromTitle } from "@/lib/event-slug"
import { isValidWindow, localInputToUtc } from "@/lib/registration-window"
import { localDateTimeToUtc } from "@/lib/time-zone"
import { newEventDefaults } from "@/lib/event-create"
import { QUESTION_LIMIT, QUESTION_TYPES } from "@/lib/event-questions"
import { parsedQuestion, questionRefId } from "@/lib/mcp-question-ops"
import { refusalBody } from "@/lib/question-answer"
import { followUpProblem } from "@/lib/question-follow-up"
import { questionRoleProblem } from "@/lib/question-role"
import { DISPLAY_SCOPES, scopeProblem } from "@/lib/question-scope"
import { SHIFT_INSTRUCTIONS_MAX } from "@/lib/shift-info"
import { COMMITTED_STATUSES } from "@/lib/registration-capacity"
import { posteKey } from "@/lib/poste-suggestions"
import { posteSectorOf } from "@/lib/poste-sector"
import { sectorName, sectorNameTaken, SECTOR_NAME_MAX } from "@/lib/sectors"
import { orgTimeZone } from "@/lib/time-zone"
import { compareCodeUnits } from "./sort-order"
import { frenchShiftProblem } from "./shift-problem-answer"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("planningAnswers")
const events = frenchAnswers("eventAnswers")

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any

export const MCP_PROPOSAL_MAX_OPERATIONS = 100

const id = z.string().min(1).max(64)
const ref = z.string().regex(/^[A-Za-z0-9_-]{1,32}$/, "Une clé locale (ref) : lettres, chiffres, tirets, 32 caractères au plus.")
const minimum = z.number().int().min(1).max(1000).nullable()
const instructions = z.string().max(SHIFT_INSTRUCTIONS_MAX).nullable()

const shiftChanges = z.object({
  label: cappedText(SHIFT_LABEL_MAX, "shiftLabel").refine(notBlank, { message: "Le libellé du créneau est obligatoire." }).optional(),
  date: civilDateSchema.optional(),
  startTime: clockSchema.optional(),
  endTime: clockSchema.optional(),
  capacity: shiftCapacitySchema.optional(),
  minVolunteers: minimum.optional(),
  waitlistEnabled: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  instructions: instructions.optional(),
}).strict()

const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Date et heure locales, au format AAAA-MM-JJTHH:MM.")

/** The fields of a new event an assistant may fill (lot 5b): those of the event form, nothing about publication. */
export const newEventFields = z.object({
  title: cappedText(EVENT_TITLE_MAX, "title").refine(notBlank, { message: "Le titre est obligatoire." }),
  startDate: civilDateSchema,
  endDate: civilDateSchema,
  location: cappedText(EVENT_LOCATION_MAX, "location").optional(),
  description: cappedText(MARKDOWN_TEXT_MAX, "description").optional(),
  publicInstructions: cappedText(MARKDOWN_TEXT_MAX, "instructions").optional(),
  requirePhone: z.boolean().optional(),
  /** Sign-ups open and close at these local times, in the organisation's zone; absent = from publication, until the end. */
  registrationOpensAt: localDateTime.optional(),
  registrationClosesAt: localDateTime.optional(),
  ...cancelDeadlineSchema,
}).strict()

export type NewEventFields = z.infer<typeof newEventFields>

export const proposalOperationSchema = z.discriminatedUnion("op", [
  newEventFields.extend({ op: z.literal("create_event") }).strict(),
  z.object({ op: z.literal("create_sector"), ref, name: z.string() }).strict(),
  z.object({ op: z.literal("rename_sector"), sectorId: id, name: z.string() }).strict(),
  z.object({
    op: z.literal("create_shift"),
    roleName: cappedText(SHIFT_ROLE_NAME_MAX, "roleName").refine(notBlank, { message: "Le nom du poste est obligatoire." }),
    label: cappedText(SHIFT_LABEL_MAX, "shiftLabel").refine(notBlank, { message: "Le libellé du créneau est obligatoire." }),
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
  z.object({
    op: z.literal("create_question"),
    /** A key for a follow-up created later in the proposal to name this question by (parentRef). */
    ref: ref.optional(),
    label: z.string().max(120),
    type: z.enum(QUESTION_TYPES),
    options: z.array(z.string().max(60)).max(12).optional(),
    required: z.boolean().optional(),
    minValue: z.number().nullable().optional(),
    maxValue: z.number().nullable().optional(),
    roleName: z.string().max(100).nullable().optional(),
    parentId: id.optional(),
    parentRef: ref.optional(),
    showIfValues: z.array(z.string().max(60)).max(12).optional(),
    displayScope: z.enum(DISPLAY_SCOPES).optional(),
    displayRoleNames: z.array(z.string().max(100)).max(100).optional(),
  }).strict(),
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
  /**
   * The event's active questions when the proposal adds some (lot 5c), sorted: `id:fingerprint`,
   * so a question reworded or given other choices between review and apply (a follow-up hangs on
   * its answers) makes the proposal « moved » (security review of 17 December 2026).
   */
  questions?: string[]
  /** A new event (lot 5b): whether its sectors would be on, from the organisation's default. */
  newEvent?: { sectorsEnabled: boolean }
}

export type ProposalPreview = {
  /** A new event (lot 5b): its title and days. */
  eventCreated?: { title: string; startDate: string; endDate: string }
  sectorsCreated: number
  sectorsRenamed: number
  shiftsCreated: number
  shiftsEdited: number
  /** Sign-up questions added (lot 5c); absent in older proposals. */
  questionsCreated?: number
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
  return `{${Object.keys(obj).filter((k) => obj[k] !== undefined).sort(compareCodeUnits).map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`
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
export async function checkProposal(db: Db, organizationId: string, eventId: string | null, rawOperations: unknown, now: Date): Promise<CheckedProposal> {
  const parsed = proposalOperationsSchema.safeParse(rawOperations)
  if (!parsed.success) {
    return { ok: false, problems: parsed.error.issues.slice(0, 20).map((i) => ({ index: typeof i.path[0] === "number" ? i.path[0] : null, message: `${i.path.slice(1).join(".") || "opération"} : ${i.message}` })) }
  }
  const operations = parsed.data
  if (eventId === null) return checkNewEvent(db, organizationId, operations, now)
  const misplaced = operations.findIndex((o) => o.op === "create_event")
  if (misplaced >= 0) return { ok: false, problems: [{ index: misplaced, message: "create_event crée un nouvel événement : utilisez propose_new_event, sans eventId." }] }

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
  const asksQuestions = operations.some((o) => o.op === "create_question")
  const live: { roleName: string; sectorId: string | null; status: string; updatedAt: Date }[] = operations.some((o) => o.op === "create_shift" || o.op === "create_question")
    ? await db.shift.findMany({ where: { eventId, status: { not: "cancelled" } }, select: { roleName: true, sectorId: true, status: true, updatedAt: true } })
    : []

  const questions: QuestionCandidate[] = asksQuestions
    ? await db.eventQuestion.findMany({ where: { eventId, archivedAt: null }, select: { id: true, label: true, type: true, options: true, parentId: true } })
    : []
  const baseline: ProposalBaseline = { shifts: {}, sectors: {}, postes: {}, sectorsAdopted: Boolean(event.sectorsAdoptedAt), ...(asksQuestions ? { questions: questions.map(questionBaseline).sort(compareCodeUnits) } : {}) }
  const preview: ProposalPreview = { sectorsCreated: 0, sectorsRenamed: 0, shiftsCreated: 0, shiftsEdited: 0, ...(asksQuestions ? { questionsCreated: 0 } : {}), rescheduledWithPeople: [] }
  const problems = checkOperations(operations, { startDate: event.startDate, endDate: event.endDate, sectors, edited, committed, live, questions, sectorsUsable: Boolean(event.sectorsAdoptedAt) || event.sectorsEnabled }, baseline, preview)
  if (problems.length > 0) return { ok: false, problems }
  return { ok: true, operations, baseline, preview }
}

type CheckContext = {
  startDate: Date
  endDate: Date
  sectors: { id: string; name: string; archivedAt: Date | null }[]
  edited: Record<string, unknown>[]
  committed: Map<string, number>
  live: { roleName: string; sectorId: string | null; status: string; updatedAt: Date }[]
  /** The event's active questions (lot 5c), as the follow-up rules read them. */
  questions: QuestionCandidate[]
  sectorsUsable: boolean
}

type QuestionCandidate = { id: string; label: string; type: string; options: string[]; parentId: string | null }

/**
 * A new event (lot 5b): `create_event` first and only once, then sectors and shifts created with
 * it. Its days, title, sign-up window and the organisation's default for sectors are checked here;
 * the shifts and sectors by the same rules as for an existing event, against the new event's days.
 */
async function checkNewEvent(db: Db, organizationId: string, operations: ProposalOperation[], now: Date): Promise<CheckedProposal> {
  const first = operations[0]
  if (first.op !== "create_event") return { ok: false, problems: [{ index: 0, message: "La première opération crée l'événement : create_event." }] }
  const problems: ProposalProblem[] = []
  operations.forEach((o, index) => {
    if (index === 0) return
    if (o.op === "create_event") problems.push({ index, message: "Un seul create_event par proposition." })
    else if (o.op === "update_shift" || o.op === "rename_sector") problems.push({ index, message: "Un nouvel événement n'a encore ni créneau ni secteur à modifier : créez-les (create_shift, create_sector)." })
    else if (o.op === "create_shift" && o.sectorId) problems.push({ index, message: "Un nouvel événement n'a pas encore de secteur : créez-le avec create_sector et nommez-le par sectorRef." })
  })
  if (problems.length > 0) return { ok: false, problems }

  const org: { timeZone: string | null } | null = await db.organization.findUnique({ where: { id: organizationId }, select: { timeZone: true } })
  if (!org) return { ok: false, problems: [{ index: null, message: "Organisation introuvable." }] }
  const zone = orgTimeZone(org)
  const fail = (message: string): CheckedProposal => ({ ok: false, problems: [{ index: 0, message }] })
  if (!isOrderedPeriod(first.startDate, first.endDate)) return fail(common("date.order"))
  if (first.endDate < civilToday(now, zone)) return fail("Ces dates sont passées : un nouvel événement se termine aujourd'hui ou plus tard.")
  const slugged = eventSlugFromTitle(first.title)
  if ("error" in slugged) return fail(slugged.error)
  const toInstant = (v: string | undefined) => (v ? localInputToUtc(v, zone, localDateTimeToUtc) : null)
  if (!isValidWindow(toInstant(first.registrationOpensAt), toInstant(first.registrationClosesAt))) return fail(events("windowOrder"))

  const { sectorsEnabled } = await newEventDefaults(db, organizationId)
  const baseline: ProposalBaseline = { shifts: {}, sectors: {}, postes: {}, sectorsAdopted: false, newEvent: { sectorsEnabled } }
  const asksQuestions = operations.some((o) => o.op === "create_question")
  if (asksQuestions) baseline.questions = []
  const preview: ProposalPreview = { eventCreated: { title: first.title.trim(), startDate: first.startDate, endDate: first.endDate }, sectorsCreated: 0, sectorsRenamed: 0, shiftsCreated: 0, shiftsEdited: 0, ...(asksQuestions ? { questionsCreated: 0 } : {}), rescheduledWithPeople: [] }
  const day = (d: string) => new Date(`${d}T00:00:00Z`)
  const shiftProblems = checkOperations(operations.slice(1), { startDate: day(first.startDate), endDate: day(first.endDate), sectors: [], edited: [], committed: new Map(), live: [], questions: [], sectorsUsable: sectorsEnabled }, baseline, preview)
  // Positions in the whole list, create_event included.
  if (shiftProblems.length > 0) return { ok: false, problems: shiftProblems.map((p) => ({ ...p, index: p.index === null ? null : p.index + 1 })) }
  return { ok: true, operations, baseline, preview }
}

/** The sector and shift operations, checked in order against `ctx`; fills `baseline` and `preview`. */
function checkOperations(operations: ProposalOperation[], ctx: CheckContext, baseline: ProposalBaseline, preview: ProposalPreview): ProposalProblem[] {
  const { sectors, edited, committed, live, sectorsUsable } = ctx
  const event = { startDate: ctx.startDate, endDate: ctx.endDate }
  const problems: ProposalProblem[] = []
  const byId = new Map(edited.map((s) => [s.id as string, s]))
  const refs = new Set<string>()
  // Names as they will be, to refuse two sectors of one name within the proposal too.
  const names = sectors.map((s) => ({ id: s.id, name: s.name, archivedAt: s.archivedAt, displayOrder: 0 }))
  const seenShifts = new Set<string>()
  // Postes a question may name: the event's, and those the proposal's new shifts create.
  const roles = [...new Set([...live.map((s) => s.roleName), ...operations.flatMap((o) => (o.op === "create_shift" ? [o.roleName.trim()] : []))])]
  const candidates: QuestionCandidate[] = [...ctx.questions]
  const questionRefs = new Set<string>()

  operations.forEach((o, index) => {
    const fail = (message: string) => problems.push({ index, message })
    if (o.op === "create_event") return fail("create_event vient en premier, une seule fois.")
    if (o.op === "create_question") {
      if (o.parentId && o.parentRef) return fail("Une question existante (parentId) ou créée ici (parentRef), pas les deux.")
      if (o.ref && questionRefs.has(o.ref)) return fail(`La clé locale « ${o.ref} » est déjà utilisée dans cette proposition.`)
      if (o.parentRef && !questionRefs.has(o.parentRef)) return fail(`La clé locale « ${o.parentRef} » doit être créée par une opération create_question placée avant.`)
      const parsed = parsedQuestion(o)
      if (!parsed.ok) return fail(parsed.message)
      const q = parsed.question
      if (candidates.length >= QUESTION_LIMIT) return fail(`${QUESTION_LIMIT} questions au plus par événement${ctx.questions.length ? ` (il en a déjà ${ctx.questions.length})` : ""}.`)
      const roleProblem = questionRoleProblem(q.roleName, roles)
      if (roleProblem) return fail(refusalBody(roleProblem).error)
      if (!q.parentId && q.displayScope) {
        const scope = scopeProblem({ displayScope: q.displayScope, displayRoleNames: q.displayRoleNames ?? [] }, roles)
        if (scope) return fail(refusalBody(scope).error)
      }
      if (q.parentId) {
        const follow = followUpProblem({ selfId: null, parentId: q.parentId, showIfValues: q.showIfValues ?? [] }, candidates)
        if (follow) return fail(refusalBody(follow).error)
      }
      candidates.push({ id: o.ref ? questionRefId(o.ref) : `new:${index}`, label: q.label, type: q.type, options: q.options, parentId: q.parentId ?? null })
      if (o.ref) questionRefs.add(o.ref)
      preview.questionsCreated = (preview.questionsCreated ?? 0) + 1
      return
    }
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
      if (o.startTime === o.endTime) return fail(say("shift.sameTime"))
      if (!isDayInPeriod(o.date, event.startDate, event.endDate)) return fail(say("shift.outsideEvent"))
      const min = minVolunteersProblem(o.minVolunteers ?? null, o.capacity)
      if (min) return fail(frenchShiftProblem(min))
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
    if (set.date && !isDayInPeriod(set.date, event.startDate, event.endDate)) return fail(say("shift.outsideEvent"))
    if (start === end) return fail(say("shift.sameTime"))
    const min = minVolunteersProblem(set.minVolunteers !== undefined ? set.minVolunteers : (shift.minVolunteers as number | null), capacity)
    if (min) return fail(frenchShiftProblem(min))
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
  return problems
}

/** One active question in the baseline: its id and what a follow-up depends on (wording, type, choices, its own parent). */
export function questionBaseline(q: { id: string; label: string; type: string; options: string[]; parentId: string | null }): string {
  const fingerprint = createHash("sha256").update(JSON.stringify([q.label, q.type, q.options, q.parentId])).digest("base64url").slice(0, 16)
  return `${q.id}:${fingerprint}`
}

/** The same starting state at apply as at review, compared as text with a fixed key order. */
export function sameBaseline(a: unknown, b: unknown): boolean {
  return stableStringify(a) === stableStringify(b)
}
