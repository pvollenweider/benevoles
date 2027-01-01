// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The transactional side of a member merge (#600): loads both records and their relations under
 * lock, builds the plan with src/lib/member-merge.ts (pure), applies it, regenerates the tokens
 * of every row moved (same mechanism as #542, src/lib/token-vault.ts), turns the absorbed record
 * into a tombstone, and writes the audit entry — all with the transaction's own client, so the
 * merge and its trace commit together (OrgLog.create here never swallows an error, unlike
 * src/lib/org-log.ts's logOrgEvent).
 *
 * Server-only: imports the generated Prisma client. Never imported from src/lib modules reachable
 * by client components (see CLAUDE.md) — only from the API route.
 */

import { parsePersonalLayers, storedPersonalLayers, stricterLimits } from "./workload-personal"
import type { OrgScopedPrisma } from "./prisma-org"
import { generateToken } from "./utils"
import { registrationToken, linkToken } from "./token-vault"
import { clearOrgLinkData } from "./org-link"
import { addressHash } from "./notifications/smtp-outcome"
import { env } from "./env"
import {
  buildMergePlan,
  refuseMerge,
  resolvedFields,
  type MemberMergeChoices,
  type MemberMergeInput,
  type MergePlan,
  type VolunteerLite,
} from "./member-merge"
import type { LogActor } from "./event-log"
import { cancelOutboxForMergedMember, MERGED_MEMBER_CANCEL_REASON } from "./outbox-merge-cancel"
import { planReminderOccurrenceMerge } from "./reminder-occurrence-merge"
import { endSwapsIn } from "./shift-swap-server"
import { mergeAvailability } from "./event-availability-data"
import { mergeDraftAssignments } from "./draft-assignments-lifecycle"
import { mergeProposalData } from "./proposal-runs-lifecycle"
import type { Tx } from "./registration-capacity"
import { compareCodeUnits } from "./sort-order"
import { emailEqualsInsensitive } from "@/lib/email-lookup"
import { frenchAnswers } from "@/i18n/answers"

const common = frenchAnswers("commonAnswers")

export class MergeConflictError extends Error {
  constructor(message: string, readonly status: 404 | 409 = 409) {
    super(message)
  }
}

function toLite(v: {
  id: string; firstName: string; lastName: string; email: string | null; phone: string | null
  tags: string[]; notes: string | null; birthDate: Date | null; availabilityPeriods: string[]
  availabilityNote: string | null; active: boolean; createdAt: Date; organizationId: string | null; mergedIntoId: string | null
  erasedAt: Date | null
}): VolunteerLite {
  return { ...v }
}

const VOLUNTEER_SELECT = {
  id: true, firstName: true, lastName: true, email: true, phone: true, tags: true, notes: true,
  birthDate: true, availabilityPeriods: true, availabilityNote: true, active: true, createdAt: true,
  organizationId: true, mergedIntoId: true, erasedAt: true,
} as const

const SHIFT_SELECT = { id: true, eventId: true, roleName: true, label: true, date: true, startTime: true, endTime: true, minAge: true, maxPerVolunteer: true, reservedTags: true, reservedQuestionId: true, reservedAnswers: true, overlapAllowed: true } as const

export interface MemberMergeResult {
  keepId: string
  absorbId: string
  plan: MergePlan
  tokensRegenerated: { registrations: number; invites: number }
  outboxCancelled: number
}

/**
 * Loads everything the pure planner needs, builds the plan and — unless `dryRun` — applies it.
 * `dryRun: true` is the preview endpoint: it locks nothing and writes nothing.
 */
export async function loadMergeInput(db: OrgScopedPrisma, keepId: string, absorbId: string): Promise<MemberMergeInput | { error: string; status: 404 | 409 }> {
  const [keepRow, absorbRow] = await Promise.all([
    db.volunteer.findFirst({ where: { id: keepId }, select: VOLUNTEER_SELECT }),
    db.volunteer.findFirst({ where: { id: absorbId }, select: VOLUNTEER_SELECT }),
  ])
  if (!keepRow || !absorbRow) return { error: common("notFound"), status: 404 }
  const keep = toLite(keepRow)
  const absorb = toLite(absorbRow)
  const refusal = refuseMerge({ keep, absorb })
  if (refusal) return { error: refusal, status: 409 }

  const [keepRegistrations, absorbRegistrations, keepInvites, absorbInvites, keepShiftDeclines, absorbShiftDeclines, keepAnswers, absorbAnswers, absorbPushSubscriptions, absorbDeliveryOutcomes, sectorLeadersMatchingAbsorbed] = await Promise.all([
    db.registration.findMany({ where: { volunteerId: keepId }, select: { id: true, eventId: true, shiftId: true, status: true, checkedInAt: true, attendanceStatus: true } }),
    db.registration.findMany({ where: { volunteerId: absorbId }, select: { id: true, eventId: true, shiftId: true, status: true, checkedInAt: true, attendanceStatus: true } }),
    db.memberInvite.findMany({ where: { volunteerId: keepId }, select: { id: true, eventId: true, usedAt: true } }),
    db.memberInvite.findMany({ where: { volunteerId: absorbId }, select: { id: true, eventId: true, usedAt: true } }),
    db.shiftDecline.findMany({ where: { volunteerId: keepId }, select: { id: true, shiftId: true, declinedAt: true } }),
    db.shiftDecline.findMany({ where: { volunteerId: absorbId }, select: { id: true, shiftId: true, declinedAt: true } }),
    db.questionAnswer.findMany({ where: { volunteerId: keepId }, select: { id: true, questionId: true, eventId: true, values: true } }),
    db.questionAnswer.findMany({ where: { volunteerId: absorbId }, select: { id: true, questionId: true, eventId: true, values: true } }),
    db.pushSubscription.findMany({ where: { volunteerId: absorbId }, select: { id: true, endpoint: true } }),
    db.deliveryOutcome.findMany({ where: { volunteerId: absorbId }, select: { id: true, addressHash: true } }),
    absorb.email
      ? db.sectorLeader.findMany({ where: { email: emailEqualsInsensitive(absorb.email) }, select: { id: true, eventId: true, roleName: true, email: true } })
      : Promise.resolve([]),
  ])

  const shiftIds = [...new Set([...keepRegistrations, ...absorbRegistrations].map((r) => r.shiftId))]
  const shifts = shiftIds.length ? await db.shift.findMany({ where: { id: { in: shiftIds } }, select: SHIFT_SELECT }) : []
  // The event setting of the shifts compared (#1467), by event: a merge may span several events.
  const events = shifts.length ? await db.event.findMany({ where: { id: { in: [...new Set(shifts.map((s) => s.eventId))] } }, select: { id: true, overlapsAllowed: true } }) : []

  // The DeliveryOutcome rule compares against the KEPT member's final address (what the member's
  // address will actually be once the merge's field choices are applied), not necessarily its
  // pre-merge one.
  const keepAddressHash = null // resolved by the caller once choices are known (see mergeInputWithAddressHash)

  return {
    keep, absorb, shifts,
    eventOverlapsAllowed: Object.fromEntries(events.map((e) => [e.id, e.overlapsAllowed])),
    keepRegistrations, absorbRegistrations, keepInvites, absorbInvites,
    keepShiftDeclines, absorbShiftDeclines, keepAnswers, absorbAnswers,
    absorbPushSubscriptions, absorbDeliveryOutcomes, sectorLeadersMatchingAbsorbed,
    keepAddressHash,
  }
}

/** Fills in `keepAddressHash` once the final resolved email is known (depends on the field choices). */
export function withKeepAddressHash(input: MemberMergeInput, finalEmail: string | null): MemberMergeInput {
  return { ...input, keepAddressHash: finalEmail ? addressHash(finalEmail, env.AUTH_SECRET) : null }
}

/**
 * Runs the merge in one transaction: locks both rows (fixed id order), re-validates under lock
 * (guards the double-submit / concurrent-merge race), applies the plan, regenerates tokens, turns
 * the absorbed record into a tombstone, and writes the OrgLog entry — all or nothing.
 */
export async function runMemberMerge(
  db: OrgScopedPrisma,
  organizationId: string,
  actor: LogActor,
  keepId: string,
  absorbId: string,
  choices: MemberMergeChoices,
): Promise<MemberMergeResult> {
  return db.$transaction(async (tx) => {
    // Lock both rows in a fixed order (ascending id) so two concurrent merges touching the same
    // pair never deadlock.
    const [a, b] = [keepId, absorbId].sort(compareCodeUnits)
    await tx.$queryRaw`SELECT id FROM "Volunteer" WHERE id = ANY(${[a, b]}::text[]) ORDER BY id FOR UPDATE`

    const loaded = await loadMergeInput(tx as unknown as OrgScopedPrisma, keepId, absorbId)
    if ("error" in loaded) throw new MergeConflictError(loaded.error, loaded.status)

    // The DeliveryOutcome rule compares against the kept member's FINAL address (after the field
    // choices are applied), not necessarily its pre-merge one — resolvedFields doesn't depend on
    // keepAddressHash, so this is safe to compute before building the real plan.
    const finalEmail = resolvedFields(loaded, choices).email
    const input = withKeepAddressHash(loaded, finalEmail)
    const plan = buildMergePlan(input, choices)

    // Custom reminder send state (#1139): the occurrences keep their key (event, local day, rule)
    // and their outbox rows. Reading both sides under the same lock lets the plan below retain a
    // `sent` reminder over anything else, so moving the registrations cannot make the next run
    // send the same reminder again.
    const [keepOccurrences, absorbOccurrences] = await Promise.all([
      tx.reminderOccurrence.findMany({
        where: { volunteerId: keepId },
        select: { id: true, eventId: true, localDay: true, ruleId: true, status: true, outboxId: true, sentAt: true },
      }),
      tx.reminderOccurrence.findMany({
        where: { volunteerId: absorbId },
        select: { id: true, eventId: true, localDay: true, ruleId: true, status: true, outboxId: true, sentAt: true },
      }),
    ])
    const occurrencePlan = planReminderOccurrenceMerge(keepOccurrences, absorbOccurrences)

    // Swap requests of either record (#1174): the registrations change hands or links, so no
    // agreement given before the merge is applied after it. Ended in the same commit.
    await endSwapsIn(tx, { volunteerIds: [keepId, absorbId] }, "volunteer_gone", actor)

    // 1. Resolve same-shift conflicts first: cancel the losing registration(s) before reassigning,
    // so the partial unique index (shiftId, volunteerId) for live statuses is never hit.
    for (const { id, keptId } of plan.registrationsToCancel) {
      const before = await tx.registration.findFirstOrThrow({ where: { id }, select: { eventId: true } })
      // Cancelled first: the update locks the row and returns its latest marker, and a place no longer
      // active can't be marked any more, so a marking made at the same time is never lost.
      const losing = await tx.registration.update({ where: { id }, data: { status: "cancelled" }, select: { outsideVolunteering: true } })
      // The two records disagree (#1929): the marker set by the organisation is kept, so paid hours
      // never become volunteering through a merge. Reversible from the registrations list.
      if (losing.outsideVolunteering) await tx.registration.update({ where: { id: keptId }, data: { outsideVolunteering: true } })
      await tx.eventLog.create({
        data: {
          eventId: before.eventId,
          actorType: actor.type,
          actorId: "id" in actor ? (actor.id ?? null) : null,
          action: "registration.cancelled",
          entityType: "Registration",
          entityId: id,
          changes: { reason: { from: "member_merge_conflict", to: "cancelled" } },
        },
      })
    }

    // 2. Delete the losing rows of same-question / same-event conflicts outright (they'd
    // otherwise collide with the winner once reassigned to the same volunteerId).
    if (plan.answerIdsToDrop.length) await tx.questionAnswer.deleteMany({ where: { id: { in: plan.answerIdsToDrop } } })
    if (plan.inviteIdsToDelete.length) await tx.memberInvite.deleteMany({ where: { id: { in: plan.inviteIdsToDelete } } })
    // « Je ne peux pas » answers (#1303): the losing duplicate or an answer on a shift now held goes,
    // the other answers of the absorbed record move to the kept one.
    if (plan.shiftDeclineIdsToDrop.length) await tx.shiftDecline.deleteMany({ where: { id: { in: plan.shiftDeclineIdsToDrop } } })

    // 3. Reassign every remaining relation of the inventory from the absorbed record to the kept one.
    if (plan.registrationsToReassign.length) await tx.registration.updateMany({ where: { id: { in: plan.registrationsToReassign } }, data: { volunteerId: keepId } })
    if (plan.inviteIdsToReassign.length) await tx.memberInvite.updateMany({ where: { id: { in: plan.inviteIdsToReassign } }, data: { volunteerId: keepId } })
    if (plan.shiftDeclineIdsToReassign.length) await tx.shiftDecline.updateMany({ where: { id: { in: plan.shiftDeclineIdsToReassign } }, data: { volunteerId: keepId } })
    if (plan.answerIdsToReassign.length) await tx.questionAnswer.updateMany({ where: { id: { in: plan.answerIdsToReassign } }, data: { volunteerId: keepId } })
    if (plan.deliveryOutcomeIdsToReassign.length) await tx.deliveryOutcome.updateMany({ where: { id: { in: plan.deliveryOutcomeIdsToReassign } }, data: { volunteerId: keepId } })
    // Push subscriptions are dropped, never moved (owner decision, #600): a device subscribed
    // through the absorbed record's wrong-address link may belong to someone else.
    if (plan.pushSubscriptionIdsToDelete.length) await tx.pushSubscription.deleteMany({ where: { id: { in: plan.pushSubscriptionIdsToDelete } } })
    // Personal workload limits (#1171, lot 2): moved to the kept record; where both had a row on
    // the same event, the stricter value of each field is kept (Codex), then reported below.
    const absorbLimits: { id: string; eventId: string; values: unknown; updatedBy: string }[] = await tx.eventVolunteerLimit.findMany({ where: { volunteerId: absorbId }, select: { id: true, eventId: true, values: true, updatedBy: true } })
    for (const l of absorbLimits) {
      const kept: { id: string; values: unknown; updatedBy: string } | null = await tx.eventVolunteerLimit.findFirst({ where: { volunteerId: keepId, eventId: l.eventId }, select: { id: true, values: true, updatedBy: true } })
      if (!kept) {
        await tx.eventVolunteerLimit.update({ where: { id: l.id }, data: { volunteerId: keepId } })
        continue
      }
      // Layer by layer: the organisation's with the organisation's, the person's with the person's.
      const k = parsePersonalLayers(kept.values), x = parsePersonalLayers(l.values)
      const merged = storedPersonalLayers({ admin: stricterLimits(k.admin, x.admin), volunteer: stricterLimits(k.volunteer, x.volunteer) })
      if (merged) await tx.eventVolunteerLimit.update({ where: { id: kept.id }, data: { values: merged } })
      await tx.eventVolunteerLimit.delete({ where: { id: l.id } })
    }
    // Dated availability (#1146): moved event by event; where both records answered differently,
    // the kept record's answers stay, flagged for review, never united (src/lib/event-availability.ts).
    await mergeAvailability(tx as unknown as Tx, keepId, absorbId)
    // Draft assignments (#1146, lot C): moved, « à revoir » (another record's answer judged them);
    // a pending draft on a shift the kept record already has one on is discarded.
    await mergeDraftAssignments(tx as unknown as Tx, keepId, absorbId)
    // Generated proposals (#1172): hour targets moved (the kept record's wins, never summed), and
    // the absorbed record removed from every run, which then reads as stale.
    await mergeProposalData(tx as unknown as Tx, organizationId, keepId, absorbId)
    // Shift roster choices (#1068) are dropped too: a merge is not the person's consent. The
    // absorbed record's choices go, and so do the kept record's on the events where registrations
    // just moved to it, so nobody is shown on those events until they choose again.
    const movedEventIds = [...new Set(loaded.absorbRegistrations.map((r) => r.eventId))]
    await tx.rosterConsent.deleteMany({
      where: { OR: [{ volunteerId: absorbId }, ...(movedEventIds.length ? [{ volunteerId: keepId, eventId: { in: movedEventIds } }] : [])] },
    })
    // Pending public sign-ups waiting for their email confirmation (#1253) are not moved either: a
    // merge does not prove the absorbed record's address. Its provisional places are cancelled (the
    // rows stay for history) and the pending request goes; a later click on the old link does nothing.
    await tx.registration.updateMany({ where: { volunteerId: absorbId, status: "unconfirmed" }, data: { status: "cancelled", signupConfirmationId: null } })
    await tx.signupConfirmation.deleteMany({ where: { volunteerId: absorbId } })
    // Series of dates (#1921): the same person, so the kept record follows them from now on. A
    // date the kept record already holds is linked, not taken twice (registration-series-server.ts).
    await tx.registrationSeries.updateMany({ where: { volunteerId: absorbId }, data: { volunteerId: keepId } })
    // Declared absences (#1923): the same person, so they still apply to the kept record.
    await tx.volunteerAbsence.updateMany({ where: { volunteerId: absorbId }, data: { volunteerId: keepId } })
    // Notes between teams (#1928): the same person wrote them.
    await tx.teamNote.updateMany({ where: { volunteerId: absorbId }, data: { volunteerId: keepId } })
    // « Je peux dépanner » (#1927): an agreement to receive emails is never carried to another
    // record, whose address may differ. The kept record's own stays only with its own address; the
    // person can agree again.
    await tx.replacementPoolMember.deleteMany({ where: { volunteerId: { in: finalEmail === loaded.keep.email ? [absorbId] : [absorbId, keepId] } } })
    // Handovers of a series (#1923, lot 5d): a live one between the two records would hand the
    // series to its own holder, so it ends; the others follow the kept record on both sides.
    // A live one addressed to either record's address ends too: one to the absorbed address would
    // create a second record at acceptance, one between the two records would hand the series to
    // its own holder. The addresses are those read before the tombstone update cleared them.
    const mergedAddresses = [loaded.absorb.email, loaded.keep.email].filter((e): e is string => !!e)
    await tx.seriesHandover.updateMany({
      where: {
        status: { in: ["open", "approval"] },
        OR: [
          { volunteerId: absorbId, recipientId: keepId },
          { volunteerId: keepId, recipientId: absorbId },
          ...(loaded.absorb.email ? [{ recipientEmail: emailEqualsInsensitive(loaded.absorb.email) }] : []),
          ...mergedAddresses.map((email) => ({ volunteerId: { in: [absorbId, keepId] }, recipientEmail: emailEqualsInsensitive(email) })),
        ],
      },
      data: { status: "impossible", endedAt: new Date(), endReason: "member_gone" },
    })
    await tx.seriesHandover.updateMany({ where: { volunteerId: absorbId }, data: { volunteerId: keepId } })
    await tx.seriesHandover.updateMany({ where: { recipientId: absorbId }, data: { recipientId: keepId } })
    // Custom reminder send state (#1139): folded into the kept record's keys, not dropped. A sent
    // occurrence wins over any other for the same key, a terminal failed one wins over the
    // recomputable states, and a queued conflict keeps one row and cancels the superseded outbox
    // row, so no duplicate goes out after the merge.
    if (occurrencePlan.deleteKeepIds.length) {
      await tx.reminderOccurrence.deleteMany({ where: { id: { in: occurrencePlan.deleteKeepIds } } })
    }
    if (occurrencePlan.deleteAbsorbIds.length) {
      await tx.reminderOccurrence.deleteMany({ where: { id: { in: occurrencePlan.deleteAbsorbIds } } })
    }
    if (occurrencePlan.reassignIds.length) {
      await tx.reminderOccurrence.updateMany({
        where: { id: { in: occurrencePlan.reassignIds } },
        data: { volunteerId: keepId },
      })
    }
    for (const sent of occurrencePlan.markSent) {
      await tx.reminderOccurrence.update({
        where: { id: sent.id },
        data: { status: "sent", sentAt: sent.sentAt, outboxId: sent.outboxId, lastError: null },
      })
    }
    if (occurrencePlan.cancelOutboxIds.length) {
      await tx.notificationOutbox.updateMany({
        where: { id: { in: occurrencePlan.cancelOutboxIds }, status: "pending" },
        data: { status: "cancelled", lastError: MERGED_MEMBER_CANCEL_REASON, deliveryNotBefore: null },
      })
    }

    // 4. Turn the absorbed record into an inactive tombstone: no personal data left, mapped to
    // the kept record so old ids keep resolving (event-log-read.ts, member-activity-data.ts).
    // Done BEFORE the kept record takes its new values: when the organizer keeps the absorbed
    // record's address, it must be released first, or the unique (organizationId, email) index
    // refuses the kept record's update and the whole merge fails (seen in production).
    await tx.volunteer.update({
      where: { id: absorbId },
      data: {
        firstName: "", lastName: "", email: null, phone: null, notes: null, birthDate: null,
        tags: [], availabilityPeriods: [], availabilityNote: null,
        orgLinkTokenHash: null, orgLinkTokenEnc: null, orgLinkTokenLegacy: null, orgLinkIssuedAt: null,
        active: false,
        mergedIntoId: keepId,
        mergedAt: new Date(),
      },
    })

    // 5. Apply the resolved field values to the kept record.
    await tx.volunteer.update({
      where: { id: keepId },
      data: {
        firstName: plan.fields.firstName,
        lastName: plan.fields.lastName,
        email: plan.fields.email,
        phone: plan.fields.phone,
        birthDate: plan.fields.birthDate,
        availabilityNote: plan.fields.availabilityNote,
        notes: plan.fields.notes,
        tags: plan.fields.tags,
        availabilityPeriods: plan.fields.availabilityPeriods,
      },
    })

    // 6. Regenerate the tokens of every row just moved (#542 mechanism): a moved registration or
    // invite link may have been delivered to whoever actually holds the absorbed record's wrong
    // address. Old links then hit the existing "lien plus valide" page.
    for (const id of plan.tokenRegeneration.registrationIds) {
      await tx.registration.update({ where: { id }, data: registrationToken.data(generateToken()) })
    }
    for (const id of plan.tokenRegeneration.inviteIds) {
      await tx.memberInvite.update({ where: { id }, data: linkToken.data(generateToken()) })
    }
    // Same rule for the organisation-wide link (#1429): the surviving record's old one may have
    // been delivered to the absorbed record's wrong address. Cleared by id inside this
    // transaction (never by a hash read before it, which a concurrent issue could miss); the next
    // need issues a fresh one lazily, so a merge never mass-issues.
    await tx.volunteer.updateMany({ where: { id: keepId, orgLinkTokenHash: { not: null } }, data: clearOrgLinkData() })

    // 6b. Cancel pending outbox rows addressed to the absorbed record's (pre-merge) address —
    // owner decision, #600. NotificationOutbox has no FK to Volunteer (only the sealed payload
    // knows the recipient), so it can't be "reassigned" like the rest of the inventory; cancelling
    // is what stops an email still queued for the address the organizer just confirmed was wrong.
    // Uses `loaded.absorb`, captured before the tombstone update (step 4) cleared its email.
    const cancelledOutboxIds = await cancelOutboxForMergedMember(tx, organizationId, { volunteerId: absorbId, email: loaded.absorb.email })

    // 7. Invariant: no relation may remain on the absorbed record, except the DeliveryOutcome
    // rows deliberately left (owner decision, #600) for the retention purge to cascade-delete.
    const [regCount, inviteCount, declineCount, answerCount, pushCount, availabilityCount, draftCount, targetCount, occurrenceCount] = await Promise.all([
      tx.registration.count({ where: { volunteerId: absorbId } }),
      tx.memberInvite.count({ where: { volunteerId: absorbId } }),
      tx.shiftDecline.count({ where: { volunteerId: absorbId } }),
      tx.questionAnswer.count({ where: { volunteerId: absorbId } }),
      tx.pushSubscription.count({ where: { volunteerId: absorbId } }),
      tx.availabilityRequest.count({ where: { volunteerId: absorbId } }),
      tx.draftAssignment.count({ where: { volunteerId: absorbId } }),
      tx.eventVolunteerTarget.count({ where: { volunteerId: absorbId } }),
      tx.reminderOccurrence.count({ where: { volunteerId: absorbId } }),
    ])
    if (regCount || inviteCount || declineCount || answerCount || pushCount || availabilityCount || draftCount || targetCount || occurrenceCount) {
      throw new Error(`member merge invariant violated: absorbed record ${absorbId} still has relations (reg=${regCount} invite=${inviteCount} declines=${declineCount} answer=${answerCount} push=${pushCount} availability=${availabilityCount} drafts=${draftCount} targets=${targetCount} occurrences=${occurrenceCount})`)
    }

    // 8. Audit, written with the transaction's own client so it commits with the merge (unlike
    // logOrgEvent, which uses the global client and swallows errors). No personal data in `changes`.
    await tx.orgLog.create({
      data: {
        organizationId,
        actorType: actor.type,
        actorId: "id" in actor ? (actor.id ?? null) : null,
        action: "member.merged",
        entityType: "Member",
        entityId: keepId,
        changes: {
          absorbedId: { from: absorbId, to: null },
          registrationsMoved: { from: null, to: plan.registrationsToReassign.length },
          registrationsCancelled: { from: null, to: plan.registrationsToCancel.length },
          invitesMoved: { from: null, to: plan.inviteIdsToReassign.length },
          invitesDeleted: { from: null, to: plan.inviteIdsToDelete.length },
          shiftDeclinesMoved: { from: null, to: plan.shiftDeclineIdsToReassign.length },
          shiftDeclinesDropped: { from: null, to: plan.shiftDeclineIdsToDrop.length },
          answersMoved: { from: null, to: plan.answerIdsToReassign.length },
          answersDropped: { from: null, to: plan.answerIdsToDrop.length },
          pushSubscriptionsDropped: { from: null, to: plan.pushSubscriptionIdsToDelete.length },
          deliveryOutcomesReassigned: { from: null, to: plan.deliveryOutcomeIdsToReassign.length },
          reminderOccurrencesMoved: { from: null, to: occurrencePlan.reassignIds.length },
          reminderOccurrencesSuperseded: { from: null, to: occurrencePlan.deleteAbsorbIds.length + occurrencePlan.deleteKeepIds.length },
          outboxCancelled: { from: null, to: cancelledOutboxIds.length },
        },
      },
    })

    return {
      keepId,
      absorbId,
      plan,
      tokensRegenerated: { registrations: plan.tokenRegeneration.registrationIds.length, invites: plan.tokenRegeneration.inviteIds.length },
      outboxCancelled: cancelledOutboxIds.length,
    }
  }, { maxWait: 10_000, timeout: 30_000 })
}
