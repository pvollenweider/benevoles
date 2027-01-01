// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { serverTexts } from "@/i18n/answers"
import type { OrgScopedPrisma } from "./prisma-org"
import { logEvent, type LogActor } from "./event-log"
import { promoteNextInWaitlist } from "./waitlist"
import { tagVolunteerAsResponsable } from "./sector-leaders"
import { reportError } from "./report-error"
import { generateToken } from "./utils"
import { linkToken, registrationToken } from "./token-vault"
import { collectNotifications, deliverAfterResponse, enqueueNotifications } from "./notifications/outbox"
import type { Send } from "./notifications/types"
import { LIVE_STATUSES, OCCUPYING_STATUSES, isUniqueViolation } from "./registration-capacity"
import { SECTOR_LEADER_ADMIN_SELECT } from "./admin-row-selects"
import { lockEventSectors, lockSector } from "./sector-adoption"
import { leaderInviteScope } from "./leader-scope"
import { endSwapsIn } from "./shift-swap-server"
import { ATTENDANCE_TRANSITIONS, attendanceStateOf, type AttendanceState, type AttendanceTransition } from "./attendance-state"
import { compareCodeUnits } from "./sort-order"
import { retryOnConflict } from "./db-conflict"
import { eventKindOf } from "@/lib/event-kind"

const common = serverTexts("commonAnswers")
const say = serverTexts("planningAnswers")

/**
 * Admin actions on registrations, shared by the single-row routes and the bulk route (#292), so
 * "retirer", "rendre responsable" and "renvoyer le lien" behave the same whether one row or
 * fifty are selected. Every function takes the org-scoped `db` (#268): ownership is enforced
 * by the client, callers only decide *which* rows.
 */

type CancelTarget = { id: string; eventId: string; shiftId: string; status: string }

/**
 * Cancels the given registrations. Conditional on each still being live, so a row cancelled
 * meanwhile (or selected twice) isn't cancelled, logged, emailed and promoted from twice. Each
 * person removed gets one email (#703), queued in the same transaction as the cancellations
 * (#352). Then, per shift: reopen it if it was "full", and offer the freed spots to the waitlist
 * one after the other (promoteNextInWaitlist is capacity-aware and locks the shift, so
 * sequential calls give one offer per freed spot).
 */
/**
 * What « Retirer de leur créneau » removes (#1800): a place, or one waiting for its email
 * confirmation. A refused request, a waitlist entry or a pending request is not a place: removing
 * it would send « retiré » to someone who never had the shift. Checked in the write itself, so the
 * single and the bulk route remove the same rows.
 */
export const REMOVABLE_STATUSES = ["active", "unconfirmed"] as const

export async function cancelRegistrations(db: OrgScopedPrisma, actor: LogActor, targets: CancelTarget[]): Promise<string[]> {
  // In id order (#1852), like every other path that locks several registrations (a swap locks its
  // two by id): two orders over the same rows can deadlock. A transaction killed as the deadlock's
  // victim is rolled back whole and run again.
  const ordered = [...targets].sort((a, b) => compareCodeUnits(a.id, b.id))
  const { done, outboxIds } = await retryOnConflict(() => db.$transaction(async (tx) => {
    const done: CancelTarget[] = []
    for (const reg of ordered) {
      const { count } = await tx.registration.updateMany({
        where: { id: reg.id, status: { in: [...REMOVABLE_STATUSES] } },
        data: { status: "cancelled" },
      })
      if (count > 0) done.push(reg)
    }
    // Swap requests built on these places end with them (#1174), in the same commit.
    if (done.length > 0) await endSwapsIn(tx, { registrationIds: done.map((r) => r.id) }, "registration_gone", actor)
    const outbox = collectNotifications()
    // A provisional place waiting for its email confirmation (#1253) is no place yet: removing it
    // tells nobody, the volunteer has not confirmed anything.
    await queueRemovalEmails(tx, done.filter((r) => r.status !== "unconfirmed").map((r) => r.id), outbox.send)
    return { done, outboxIds: await enqueueNotifications(outbox.payloads, tx) }
  }))

  const cancelled: { reg: CancelTarget; logId: string | null }[] = []
  for (const reg of done) {
    const logId = await logEvent({
      eventId: reg.eventId,
      actor,
      action: "registration.cancelled",
      entityType: "Registration",
      entityId: reg.id,
      // shiftId unchanged: recorded so the narrative can still name the shift — see
      // describeChanges's shiftId filter in event-log-narrative.ts.
      changes: { status: { from: reg.status, to: "cancelled" }, shiftId: { from: reg.shiftId, to: reg.shiftId } },
    })
    cancelled.push({ reg, logId })
  }
  deliverAfterResponse(outboxIds)

  const byShift = new Map<string, (string | null)[]>()
  for (const { reg, logId } of cancelled) byShift.set(reg.shiftId, [...(byShift.get(reg.shiftId) ?? []), logId])

  for (const [shiftId, logIds] of byShift) {
    const shift = await db.shift.findFirst({ where: { id: shiftId }, select: { capacity: true, status: true } })
    if (shift?.status === "full") {
      // Places still held (offered, requested, unconfirmed) keep it full (#1800).
      const occupied = await db.registration.count({ where: { shiftId, status: { in: [...OCCUPYING_STATUSES] } } })
      if (occupied < shift.capacity) await db.shift.updateMany({ where: { id: shiftId }, data: { status: "open" } })
    }
    for (const logId of logIds) {
      await promoteNextInWaitlist(shiftId, logId ?? undefined).catch(reportError("waitlist.promote"))
    }
  }

  return cancelled.map((c) => c.reg.id)
}

type CancelTx = Parameters<Parameters<OrgScopedPrisma["$transaction"]>[0]>[0]

/**
 * One « registration_removed » email per person and event (#703), listing every shift just
 * removed, whatever its former status. A person without an email address gets nothing. The link is
 * that of a registration still live on the event, the cancelled ones no longer opening the
 * personal page; with none left, the email points to the event page. Dedupe key on the first
 * registration id: each one is cancelled only once, so a retried request never emails twice.
 * No organization setting switches it off: like a cancelled shift or a refused request, the
 * person must know they no longer have the place.
 */
async function queueRemovalEmails(tx: CancelTx, ids: string[], send: Send): Promise<void> {
  if (ids.length === 0) return
  const rows = await tx.registration.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      volunteerId: true,
      eventId: true,
      volunteer: { select: { firstName: true, lastName: true, email: true } },
      shift: { select: { roleName: true, label: true, date: true, startTime: true, endTime: true } },
      event: { select: { title: true, slug: true, kind: true, organizationId: true, organization: { select: { slug: true } } } },
    },
    orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }],
  })
  const byPerson = new Map<string, typeof rows>()
  for (const r of rows) {
    if (!r.volunteer.email) continue
    const key = `${r.volunteerId}\u0000${r.eventId}`
    byPerson.set(key, [...(byPerson.get(key) ?? []), r])
  }
  for (const group of byPerson.values()) {
    const { volunteerId, eventId, volunteer, event } = group[0]
    const name = `${volunteer.firstName} ${volunteer.lastName}`
    const remaining = await tx.registration.findFirst({
      where: { volunteerId, eventId, status: { in: [...LIVE_STATUSES] } },
      select: registrationToken.select,
    })
    await send({
      kind: "registration_removed",
      dedupeKey: `registration_removed:${group.map((r) => r.id).sort(compareCodeUnits)[0]}`,
      recipient: { email: volunteer.email, name },
      volunteerId,
      organizationId: event.organizationId,
      eventKind: event.kind,
      data: {
        volunteerName: name,
        eventTitle: event.title,
        orgSlug: event.organization.slug,
        eventSlug: event.slug,
        shifts: group.map((r) => ({
          roleName: r.shift.roleName,
          label: r.shift.label,
          date: r.shift.date.toISOString().slice(0, 10),
          startTime: r.shift.startTime,
          endTime: r.shift.endTime,
        })),
        editToken: remaining ? registrationToken.reveal(remaining) : null,
      },
    })
  }
}

export type AttendanceTarget = {
  id: string; eventId: string; shiftId: string; status: string
  /** The shift the client showed this registration on, when it said so (`observedShifts`). */
  observedShiftId?: string | null
  /**
   * The arrival the caller read. Kept for callers that still send it, but a successful result
   * always reports the arrival the write returned: this value may be stale once another device
   * has undone and re-recorded the presence.
   */
  checkedInAt?: Date | string | null
}

/**
 * What the client needs after one attendance action: the truth for each requested registration.
 * `moved`: the registration is no longer on the shift the action was meant for (a swap since the
 * page was read, or between the route's read and the write); nothing was written, `state` is its
 * state on the shift it holds now. `gone`: the row could not be read back at all (deleted
 * meanwhile); no state is invented, `state` is null.
 */
export type AttendanceResult =
  | { id: string; changed: boolean; state: AttendanceState; checkedInAt: string | null; moved?: true }
  | { id: string; changed: false; state: null; checkedInAt: null; gone: true }

/**
 * Lightweight attendance (#399, #1141): marks the given registrations present, undoes it, marks
 * them absent or undoes the absence, marks a present person as having left before the end or
 * undoes that departure. Only confirmed registrations, and only rows whose starting state matches
 * the transition: one conditional `updateManyAndReturn` per row testing `status`, the shift the
 * caller read (`shiftId`) and the attendance columns, so a stale request changes nothing instead of
 * overwriting a state recorded meanwhile on another device, a swap committed since the caller's
 * read is never marked on the wrong shift, and a row selected twice isn't logged twice. A target
 * whose `observedShiftId` differs from its shift is not written at all. Logs each real change.
 * Returns one result per target, in the targets' order: a changed row reports the state and the
 * arrival its own write returned (never a possibly stale value read before it); a row that did not
 * change (stale, moved, or not confirmed) is read back and returned with its current state, so the
 * client shows the truth rather than a guess.
 */
export async function setAttendance(
  db: OrgScopedPrisma,
  actor: LogActor,
  targets: AttendanceTarget[],
  transition: AttendanceTransition,
  now: Date = new Date(),
): Promise<AttendanceResult[]> {
  const plan = ATTENDANCE_TRANSITIONS[transition]
  const adminId = actor.type === "admin" ? actor.id ?? null : null
  const changed = new Set<string>()
  /** The arrival each successful write left in the database, returned by that same statement. */
  const writtenArrival = new Map<string, Date | null>()
  /** The shift each action was meant for: the one the client saw, else the one the caller read. */
  const intendedShift = (t: AttendanceTarget) => t.observedShiftId ?? t.shiftId
  for (const reg of targets) {
    if (reg.status !== "active" || changed.has(reg.id)) continue
    // The client acted on another shift than the one the registration holds now: nothing to write.
    if (intendedShift(reg) !== reg.shiftId) continue
    const written = await db.registration.updateManyAndReturn({
      where: { id: reg.id, status: "active", shiftId: reg.shiftId, ...startingStateWhere(plan.from) },
      data: attendanceData(transition, now, adminId),
      // Returned atomically: the arrival a departure keeps is the database's, not the one the
      // caller may have read before another device undid and re-recorded the presence.
      select: { id: true, checkedInAt: true },
    })
    if (written.length === 0) continue
    changed.add(reg.id)
    writtenArrival.set(reg.id, written[0].checkedInAt)
    const shiftId = { from: reg.shiftId, to: reg.shiftId }
    await logEvent({
      eventId: reg.eventId,
      actor,
      // Literals on this line: src/lib/__tests__/log-action-labels.test.ts reads them (#704).
      action: transition === "check_in" ? "registration.checked_in" : transition === "undo_check_in" ? "registration.check_in_undone" : transition === "mark_absent" ? "registration.marked_absent" : transition === "undo_absent" ? "registration.absence_undone" : transition === "mark_left_early" ? "registration.marked_left_early" : "registration.departure_undone",
      entityType: "Registration",
      entityId: reg.id,
      // Check-in entries keep the shape they have had since #399; the absence ones carry the
      // state before and after.
      changes: transition === "check_in"
        ? { checkedInAt: { from: null, to: now.toISOString() }, shiftId }
        : transition === "undo_check_in"
          ? { checkedInAt: { from: "set", to: null }, shiftId }
          : { attendance: { from: plan.from, to: plan.to }, shiftId },
    })
  }
  // The rows that did not change, read once: their state and shift as they are now in the database.
  const unchangedIds = [...new Set(targets.filter((t) => !changed.has(t.id)).map((t) => t.id))]
  const current = unchangedIds.length
    ? await db.registration.findMany({ where: { id: { in: unchangedIds } }, select: { id: true, shiftId: true, checkedInAt: true, attendanceStatus: true } })
    : []
  const currentById = new Map(current.map((r) => [r.id, r]))
  const iso = (v: Date | string | null | undefined): string | null => (v == null ? null : typeof v === "string" ? v : v.toISOString())
  return targets.map((t): AttendanceResult => {
    if (changed.has(t.id)) {
      // The arrival is the one the write returned, never the caller's possibly stale read: a
      // departure and the undo that restores the presence keep it, the other transitions write
      // it now (check-in) or clear it. A left-early result therefore always carries an arrival.
      return { id: t.id, changed: true, state: plan.to, checkedInAt: iso(writtenArrival.get(t.id)) }
    }
    const row = currentById.get(t.id)
    // Deleted between the caller's read and this one: said as such, no state invented.
    if (!row) return { id: t.id, changed: false, state: null, checkedInAt: null, gone: true }
    const result = { id: t.id, changed: false, state: attendanceStateOf(row), checkedInAt: row.checkedInAt?.toISOString() ?? null }
    return row.shiftId !== intendedShift(t) ? { ...result, moved: true } : result
  })
}

/**
 * The `where` that makes a write conditional on the transition's starting state. « Present » is
 * any row with a check-in time whose status is not "left_early": a previous release's check-in
 * can leave "absent" beside it during a rolling deployment, and « Annuler la présence », which
 * writes the four columns, must be able to clean such a row. A left-early row is not present here
 * even though it keeps its arrival: its departure is undone first (attendance-state.ts).
 */
function startingStateWhere(from: AttendanceState) {
  // `not` alone would exclude a NULL status in SQL: the normal present row has none.
  if (from === "present") return { checkedInAt: { not: null }, OR: [{ attendanceStatus: null }, { attendanceStatus: { not: "left_early" } }] }
  if (from === "absent") return { checkedInAt: null, attendanceStatus: "absent" }
  if (from === "left_early") return { checkedInAt: { not: null }, attendanceStatus: "left_early" }
  return { checkedInAt: null, attendanceStatus: null }
}

/**
 * The columns a transition writes. « Marquer parti avant la fin » and « Annuler le départ » leave
 * `checkedInAt` alone on purpose: the arrival stays known, only the departure mark is added or
 * cleared. The four attendance columns are written on every other transition.
 */
function attendanceData(transition: AttendanceTransition, now: Date, adminId: string | null) {
  switch (transition) {
    case "check_in":
      return { checkedInAt: now, attendanceStatus: null, attendanceAt: null, attendanceBy: null }
    case "undo_check_in":
    case "undo_absent":
      return { checkedInAt: null, attendanceStatus: null, attendanceAt: null, attendanceBy: null }
    case "mark_absent":
      return { checkedInAt: null, attendanceStatus: "absent", attendanceAt: now, attendanceBy: adminId }
    case "mark_left_early":
      return { attendanceStatus: "left_early", attendanceAt: now, attendanceBy: adminId }
    case "undo_left_early":
      return { attendanceStatus: null, attendanceAt: null, attendanceBy: null }
  }
}

/** One poste (`roleName`) or, since #1169, one sector (`sectorId`) of the event: exactly one. */
export type LeaderInput = { roleName?: string | null; sectorId?: string | null; name: string; email: string }

export const SECTOR_LEADER_ARCHIVED_ERROR = () => say("leader.archived")

type AddLeaderResult =
  | { status: "created"; leader: { id: string; eventId: string; roleName: string | null; sectorId: string | null; name: string; email: string; createdAt: Date } }
  | { status: "exists"; leader: unknown }
  | { status: "refused"; httpStatus: 404 | 409; error: string }

/**
 * Makes someone leader of a poste or a sector of an event (#186, #1169): creates the SectorLeader,
 * logs it, tags the member "Responsable", emails them their link. `exists` when they already lead
 * it. A sector leader needs an event that adopted sectors and an active sector of this event, read
 * under the event's then the sector's row lock (src/lib/sector-adoption.ts), the order every
 * sector write takes: an archive sent at the same time either comes first (refused) or after.
 */
export async function addSectorLeader(
  db: OrgScopedPrisma,
  ctx: { organizationId: string; actor: LogActor; event: { id: string; title: string; kind: string; organization: { slug: string } } },
  input: LeaderInput,
): Promise<AddLeaderResult> {
  const inKind = serverTexts("planningAnswers", eventKindOf(ctx.event.kind))
  const sectorId = input.sectorId ?? null
  const roleName = sectorId ? null : (input.roleName ?? null)
  if (!sectorId && !roleName) return { status: "refused", httpStatus: 409, error: inKind("leader.missing") }
  const scopeWhere = sectorId ? { sectorId } : { roleName }
  const existing = await db.sectorLeader.findFirst({ where: { eventId: ctx.event.id, ...scopeWhere, email: input.email }, select: SECTOR_LEADER_ADMIN_SELECT })
  if (existing) return { status: "exists" as const, leader: existing }

  // Clear token only in memory (the invite email needs it); the DB keeps hash + encrypted copy.
  const token = generateToken()
  // The leader and their invite email commit together (#352).
  const write = () => db.$transaction(async (tx) => {
    let sectorName: string | null = null
    // A poste of this event (#1803), like a question's poste: a typo never names a leader who would
    // silently get the volunteer list of a poste created later under that name.
    if (roleName) {
      const poste = await tx.shift.findFirst({ where: { eventId: ctx.event.id, roleName, status: { not: "cancelled" } }, select: { id: true } })
      if (!poste) return { refused: { httpStatus: 404 as const, error: inKind("leader.posteUnknown") } }
    }
    if (sectorId) {
      const event = await lockEventSectors(tx, ctx.event.id, ctx.organizationId)
      if (!event) return { refused: { httpStatus: 404 as const, error: common("notFound") } }
      if (!event.sectorsAdoptedAt) return { refused: { httpStatus: 409 as const, error: inKind("leader.noSectors") } }
      const sector = await lockSector(tx, ctx.event.id, sectorId)
      if (!sector) return { refused: { httpStatus: 404 as const, error: say("sector.notFound") } }
      if (sector.archivedAt) return { refused: { httpStatus: 409 as const, error: SECTOR_LEADER_ARCHIVED_ERROR() } }
      sectorName = sector.name
    }
    const leader = await tx.sectorLeader.create({
      data: { eventId: ctx.event.id, roleName, sectorId, name: input.name, email: input.email, ...linkToken.data(token) },
      // Returned to the admin by POST …/sector-leaders (#1009): never the stored token.
      select: SECTOR_LEADER_ADMIN_SELECT,
    })
    const outboxIds = await enqueueNotifications([{
      kind: "sector_leader_invite",
      organizationId: ctx.organizationId,
      eventKind: ctx.event.kind,
      dedupeKey: `sector_leader_invite:${leader.id}`,
      recipient: { email: leader.email, name: leader.name },
      data: {
        leaderName: leader.name,
        ...leaderInviteScope({ roleName: leader.roleName, sector: sectorName === null ? null : { name: sectorName } }),
        eventTitle: ctx.event.title,
        orgSlug: ctx.event.organization.slug,
        token,
      },
    }], tx)
    return { leader, outboxIds, sectorName }
  })
  let result: Awaited<ReturnType<typeof write>>
  try {
    result = await write()
  } catch (e) {
    // Two requests at once (#1803): the second hits the unique index, it is the same « exists ».
    if (!isUniqueViolation(e)) throw e
    const leader = await db.sectorLeader.findFirst({ where: { eventId: ctx.event.id, ...scopeWhere, email: input.email }, select: SECTOR_LEADER_ADMIN_SELECT })
    return { status: "exists" as const, leader }
  }
  if ("refused" in result) return { status: "refused", ...result.refused! }
  const { leader, outboxIds, sectorName } = result

  await logEvent({
    eventId: ctx.event.id,
    actor: ctx.actor,
    action: "sectorleader.added",
    entityType: "SectorLeader",
    entityId: leader.id,
    changes: sectorId ? { sector: { from: null, to: sectorName } } : { roleName: { from: null, to: leader.roleName } },
  })

  await tagVolunteerAsResponsable(ctx.organizationId, leader.email).catch(reportError("sector_leader.tag_member"))

  deliverAfterResponse(outboxIds)

  return { status: "created" as const, leader }
}

type ResendTarget = {
  editToken: string
  volunteer: { id: string; firstName: string; lastName: string; email: string | null }
  event: { id: string; title: string; organization: { slug: string } }
  organizationId: string
}

/** One email per volunteer and event within this span: a second click queues nothing more. */
export const ADMIN_LINK_RESEND_WINDOW_MS = 10 * 60 * 1000

/**
 * Emails volunteers their personal management link (/my/<token>) from the admin, one or in bulk
 * (#1844). Any of their live registrations for the event opens the full list, so one email per
 * volunteer is enough even when several of their rows are selected.
 *
 * Through the outbox like every other admin send: queued with the « link emailed » date in one
 * transaction, then delivered after the response. An email over a sending limit waits instead of
 * being lost, every email shows in « Emails envoyés », and a request of 500 rows no longer waits
 * for 500 SMTP round-trips. A double click within ADMIN_LINK_RESEND_WINDOW_MS queues nothing more.
 */
export async function resendManagementLinks(db: OrgScopedPrisma, targets: ResendTarget[], now = new Date()): Promise<{ sent: number; failed: number; skipped: number }> {
  const onePerVolunteer = new Map<string, ResendTarget & { volunteer: { email: string } }>()
  let skipped = 0
  for (const t of targets) {
    const email = t.volunteer.email?.trim()
    if (!email) { skipped++; continue }
    const key = `${t.event.id}\u0000${t.volunteer.id}`
    if (!onePerVolunteer.has(key)) onePerVolunteer.set(key, { ...t, volunteer: { ...t.volunteer, email } })
  }
  if (onePerVolunteer.size === 0) return { sent: 0, failed: 0, skipped }
  const span = Math.floor(now.getTime() / ADMIN_LINK_RESEND_WINDOW_MS)
  const targetsToSend = [...onePerVolunteer.values()]
  const ids = await db.$transaction(async (tx) => {
    const queued = await enqueueNotifications(targetsToSend.map((t) => {
      const name = `${t.volunteer.firstName} ${t.volunteer.lastName}`
      return {
        kind: "registration_link_resend" as const,
        recipient: { email: t.volunteer.email, name },
        volunteerId: t.volunteer.id,
        organizationId: t.organizationId,
        data: { volunteerName: name, eventTitle: t.event.title, orgSlug: t.event.organization.slug, editToken: t.editToken },
        dedupeKey: `registration_link_resend:admin:${t.event.id}:${t.volunteer.id}:${span}`,
      }
    }), tx, { organizationId: targetsToSend[0].organizationId })
    const volunteersByEvent = new Map<string, string[]>()
    for (const t of targetsToSend) volunteersByEvent.set(t.event.id, [...(volunteersByEvent.get(t.event.id) ?? []), t.volunteer.id])
    for (const [eventId, volunteerIds] of volunteersByEvent) {
      await tx.registration.updateMany({ where: { eventId, volunteerId: { in: volunteerIds }, status: { in: [...LIVE_STATUSES] } }, data: { linkEmailedAt: now } })
    }
    return queued
  })
  deliverAfterResponse(ids)
  return { sent: onePerVolunteer.size, failed: 0, skipped }
}

/**
 * Marks confirmed places as held outside volunteering (#1929), or counts them again as
 * volunteering. Conditional on each row still being confirmed and in the other state, so a double
 * click or a second device changes and logs nothing. Returns the ids changed.
 */
export async function setOutsideVolunteering(
  db: OrgScopedPrisma,
  actor: LogActor,
  targets: { id: string; eventId: string; shiftId: string; status: string }[],
  outside: boolean,
): Promise<string[]> {
  const changed: string[] = []
  for (const reg of targets) {
    if (reg.status !== "active") continue
    const { count } = await db.registration.updateMany({
      where: { id: reg.id, status: "active", outsideVolunteering: !outside },
      data: { outsideVolunteering: outside },
    })
    if (count === 0) continue
    changed.push(reg.id)
    await logEvent({
      eventId: reg.eventId,
      actor,
      action: outside ? "registration.marked_outside_volunteering" : "registration.counted_as_volunteering",
      entityType: "Registration",
      entityId: reg.id,
      changes: { outsideVolunteering: { from: !outside, to: outside }, shiftId: { from: reg.shiftId, to: reg.shiftId } },
    })
  }
  return changed
}
