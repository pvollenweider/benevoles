// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { memberWriteRefusal } from "./member-record-answer"
import { frenchAnswers } from "@/i18n/answers"
import { clearShiftDeclines } from "./shift-decline-clear"
import type { OrgScopedPrisma } from "./prisma-org"
import { logEvent, type LogActor } from "./event-log"
import { registrationToken } from "./token-vault"
import { clearOrgLinkData } from "./org-link"
import { collectNotifications, deliverAfterResponse, enqueueNotifications } from "./notifications/outbox"
import { LIVE_STATUSES, OCCUPYING_STATUSES, isUniqueViolation, lockShifts } from "./registration-capacity"
import { cancelledFrom, planRestore, type RestoredStatus } from "./registration-restore"
import { localDateTimeToUtc, orgTimeZone } from "./time-zone"
import { generateToken } from "./utils"
import { checkDutyChange, lockVolunteerRows, lockWorkloadShared, readWorkloadGate, WorkloadRefusalError } from "./workload-guard"
import { frenchWorkloadAnswers, workloadRefusalBody } from "./workload-answer"
import { AvailabilityAckError, availabilityAckBody, checkAvailabilityAcks, logAvailabilityAcks, readAvailabilityGate } from "./availability-assist-data"
import { checkShiftOverrides, ShiftOverrideError } from "./shift-override-server"
import type { ShiftOverrideBody, ShiftOverrideNeed } from "./shift-override"
import { overrideLogValue } from "./shift-override-answer"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("registrationAnswers")

/**
 * « Rétablir » (#809): puts a cancelled place or request back, as it was. Server only. The
 * rules are `planRestore`'s; this reads what they need under the shift lock, so a restore and a
 * sign-up racing for the last spot can't both win, and commits the change with its email (#352).
 */

export type RestoreResult =
  | { ok: true; status: RestoredStatus }
  | { ok: false; httpStatus: 404 | 409; error: string; code?: "workload"; workload?: string[] }
  | { ok: false; httpStatus: 409; error: string; code: "availability"; outside: ReturnType<typeof availabilityAckBody>["outside"] }
  | ({ ok: false; httpStatus: 409 } & ShiftOverrideBody)

export const ALREADY_LIVE = say("restore.alreadyLive")

export type RestoreOptions = {
  /**
   * The link that cancelled was used by someone else: every live registration of the person on
   * the event gets a new personal link, so the old one opens nothing any more. Off by default:
   * most restores fix a mistake, and a new link breaks the ones in earlier emails and calendars.
   */
  newLink?: boolean
  /**
   * Dated availability (#1146, lot B): the organiser's acknowledgement of hours the person said
   * they are not available for (availabilityAckKey), needed on an event that uses it.
   */
  availabilityAck?: readonly string[]
  /**
   * A full or closed shift (AUTHZ-15): the organiser's confirmation (src/lib/shift-override.ts),
   * bound to this registration, the shift's status, places and spots taken.
   */
  shiftOverride?: readonly string[]
}

export async function restoreRegistration(db: OrgScopedPrisma, actor: LogActor, id: string, now: Date = new Date(), options: RestoreOptions = {}): Promise<RestoreResult> {
  const reg = await db.registration.findFirst({
    where: { id },
    include: {
      volunteer: { select: { firstName: true, lastName: true, email: true, erasedAt: true, mergedIntoId: true } },
      shift: { select: { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, mealOnTheGo: true, placeId: true, capacity: true, status: true } },
      event: { select: { id: true, title: true, organizationId: true, organization: { select: { slug: true, timeZone: true } } } },
    },
  })
  if (!reg) return { ok: false, httpStatus: 404, error: common("notFound") }
  // An erased record or a merge tombstone is never put back on a shift (checked again under the lock below).
  const tombstone = memberWriteRefusal(reg.volunteer)
  if (tombstone) return { ok: false, httpStatus: 409, error: tombstone }

  // What it was before: the latest cancellation recorded for this registration.
  const cancellation = await db.eventLog.findFirst({
    where: { eventId: reg.eventId, entityType: "Registration", entityId: id, action: "registration.cancelled" },
    orderBy: { createdAt: "desc" },
    select: { changes: true },
  })
  const shiftStart = localDateTimeToUtc(reg.shift.date, reg.shift.startTime, orgTimeZone(reg.event.organization))
  const name = `${reg.volunteer.firstName} ${reg.volunteer.lastName}`

  let outcome: { ok: true; status: RestoredStatus; outboxIds: string[]; override?: ShiftOverrideNeed } | { ok: false; error: string }
  try {
    outcome = await db.$transaction(async (tx) => {
      // Workload protection (#1171): its shared lock first, as every path that adds duty.
      await lockWorkloadShared(tx, reg.eventId)
      const workloadGate = await readWorkloadGate(tx, reg.eventId)
      await lockShifts(tx, [reg.shiftId])
      // The person's row is locked: an erasure or a merge committed meanwhile is seen here.
      await lockVolunteerRows(tx, [reg.volunteerId])
      const member = await tx.volunteer.findFirst({ where: { id: reg.volunteerId }, select: { erasedAt: true, mergedIntoId: true } })
      const refusal = member ? memberWriteRefusal(member) : null
      if (refusal) return { ok: false as const, error: refusal }
      const [current, shift, occupied] = await Promise.all([
        tx.registration.findFirst({ where: { id }, select: { status: true } }),
        tx.shift.findFirst({ where: { id: reg.shiftId }, select: { status: true, capacity: true } }),
        tx.registration.count({ where: { shiftId: reg.shiftId, status: { in: [...OCCUPYING_STATUSES] } } }),
      ])
      const plan = planRestore({
        status: current?.status ?? "",
        previousStatus: cancelledFrom(cancellation?.changes),
        shiftStatus: shift?.status ?? "cancelled",
        shiftStart,
        capacity: shift?.capacity ?? 0,
        occupied,
        now,
      })
      if (!plan.ok) return { ok: false as const, error: plan.message }
      // A place or a request taken back is a commitment again: judged on the whole schedule. Then
      // dated availability (#1146, lot B), on an event that uses it: hours the person said they are
      // not available for need the organiser's acknowledgement (a request too: it holds a spot
      // again; its acceptance checks again), on the answer read under the person's lock.
      const availability = await readAvailabilityGate(tx, reg.eventId)
      // Always: a declared absence (#1923) is read under the person's lock, on every event.
      await lockVolunteerRows(tx, [reg.volunteerId])
      if (workloadGate.kind !== "off") {
        const verdict = await checkDutyChange(tx, workloadGate, reg.eventId, reg.volunteerId, { add: [reg.shift] }, { exceptRegistrationIds: [id] })
        if (!verdict.ok) throw new WorkloadRefusalError(verdict, reg.volunteerId)
      }
      // A full or closed shift needs the organiser's confirmation (AUTHZ-15), after the workload protection
      // (a hard refusal comes first), on the state read under the lock; the registration being restored is cancelled, so it never counts itself.
      const override = (await checkShiftOverrides(tx, "restore", [reg.shiftId], () => id, options.shiftOverride ?? [], { exceptRegistrationIds: [id] })).get(reg.shiftId)
      // Declared absences (#1923) on every event; availability where the event uses it.
      const acknowledged = await checkAvailabilityAcks(tx, availability, reg.eventId, reg.volunteerId, [reg.shiftId], options.availabilityAck ?? [])

      const { count } = await tx.registration.updateMany({ where: { id, status: "cancelled" }, data: { status: plan.status } })
      if (count === 0) return { ok: false as const, error: say("restore.notCancelled") }
      // A restored place takes the shift again: a « Je ne peux pas » answer for it goes (#1303).
      await clearShiftDeclines(tx, reg.volunteerId, [reg.shiftId])
      // The acknowledgement's evidence commits with the restore (#1146, lot B).
      await logAvailabilityAcks(tx, { eventId: reg.eventId, actor, via: "restore", acks: acknowledged, registrationOf: () => id })
      // New links for every live registration of the person on the event: the personal page
      // opens all of them from any one link. Clear tokens only in memory, for the email.
      let editToken = registrationToken.reveal(reg)
      if (options.newLink) {
        const live = await tx.registration.findMany({ where: { volunteerId: reg.volunteerId, eventId: reg.eventId, status: { in: [...LIVE_STATUSES] } }, select: { id: true } })
        for (const row of live) {
          const token = generateToken()
          await tx.registration.update({ where: { id: row.id }, data: registrationToken.data(token) })
          if (row.id === id) editToken = token
        }
        // The organisation-wide link gives access to this event too (#1429): a link the organiser
        // says was used by someone else is revoked with the others, or it would keep opening it.
        // Cleared by id inside the transaction, so a token issued since the registration was read
        // is revoked too; the next need issues a fresh one lazily.
        await tx.volunteer.updateMany({ where: { id: reg.volunteerId, orgLinkTokenHash: { not: null } }, data: clearOrgLinkData() })
      }
      // A place taken back can fill the shift: same rule as everywhere a place is added.
      if (plan.status === "active" && shift?.status === "open" && occupied + 1 >= (shift?.capacity ?? 0)) {
        await tx.shift.updateMany({ where: { id: reg.shiftId, status: "open" }, data: { status: "full" } })
      }

      const outbox = collectNotifications()
      if (reg.volunteer.email) {
        await outbox.send({
          kind: "registration_restored",
          recipient: { email: reg.volunteer.email, name },
          volunteerId: reg.volunteerId,
          organizationId: reg.event.organizationId,
          // Several restores of one registration are several emails: keyed on the moment.
          dedupeKey: `registration_restored:${id}:${now.getTime()}`,
          data: {
            volunteerName: name,
            eventTitle: reg.event.title,
            orgSlug: reg.event.organization.slug,
            status: plan.status,
            shift: {
              roleName: reg.shift.roleName,
              label: reg.shift.label,
              date: reg.shift.date.toISOString().slice(0, 10),
              startTime: reg.shift.startTime,
              endTime: reg.shift.endTime,
            },
            editToken,
            newLink: !!options.newLink,
          },
        })
      }
      return { ok: true as const, status: plan.status, override, outboxIds: await enqueueNotifications(outbox.payloads, tx, { organizationId: reg.event.organizationId }) }
    })
  } catch (e) {
    if (e instanceof ShiftOverrideError) return { ok: false, httpStatus: 409, ...e.body() }
    if (e instanceof AvailabilityAckError) return { ok: false, httpStatus: 409, ...availabilityAckBody(e, name, "restore") }
    if (e instanceof WorkloadRefusalError) {
      return { ok: false, httpStatus: 409, ...workloadRefusalBody(e.verdict, frenchWorkloadAnswers("lead.restore", { name })) }
    }
    // A newer live registration of the same person on this shift (Registration_shift_volunteer_live_key, #264).
    if (isUniqueViolation(e)) return { ok: false, httpStatus: 409, error: ALREADY_LIVE }
    throw e
  }
  if (!outcome.ok) return { ok: false, httpStatus: 409, error: outcome.error }

  await logEvent({
    eventId: reg.eventId,
    actor,
    action: "registration.restored",
    entityType: "Registration",
    entityId: id,
    changes: {
      status: { from: "cancelled", to: outcome.status },
      shiftId: { from: reg.shiftId, to: reg.shiftId },
      ...(options.newLink ? { personalLink: { from: "(ancien)", to: "(renouvelé)" } } : {}),
      ...(outcome.override ? { shiftOverride: { from: null, to: overrideLogValue(outcome.override) } } : {}),
    },
  })
  deliverAfterResponse(outcome.outboxIds)
  return { ok: true, status: outcome.status }
}
