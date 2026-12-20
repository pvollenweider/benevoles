// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Cancels pending outbox rows addressed to a member being permanently deleted (#667), the same
 * situation and the same matching rule as a merge's absorbed record (src/lib/outbox-merge-cancel.ts,
 * #600): NotificationOutbox carries no `volunteerId` column, so a deletion can't cascade into it
 * at the database level the way it does MemberInvite/QuestionAnswer/PushSubscription/
 * DeliveryOutcome/DuplicateDismissal. Cancelling a still-pending row instead stops an email that
 * would otherwise go out to a member record that no longer exists once this transaction commits.
 *
 * Reuses the merge module's matching rule (`matchesAbsorbedRecipient`) as is — "the recipient
 * this row was sealed for" is the same question whether the member was absorbed or deleted — with
 * its own reason constant, so a cancelled-for-deletion row reads correctly in the outbox view.
 */

import { openPayload } from "./notifications/outbox"
import { matchesAbsorbedRecipient, type AbsorbedMemberIdentity, type OutboxMergeCancelDb } from "./outbox-merge-cancel"
import type { NotificationPayload } from "./notifications/types"

import { MEMBER_DELETED_CANCEL_REASON } from "./outbox-member-deleted-reason"

export { MEMBER_DELETED_CANCEL_REASON }

export type DeletedMemberIdentity = AbsorbedMemberIdentity
export type OutboxDeletionCancelDb = OutboxMergeCancelDb

/** The organisation's pending outbox rows, opened once (#1854); a row sealed with a key rotated away is left out. */
export type OpenedPendingOutbox = { id: string; payload: NotificationPayload }[]

/**
 * Reads and opens the organisation's pending outbox rows once, for a batch of deletions (#1854):
 * a bulk deletion of 100 members used to read and decrypt them 100 times in one transaction.
 */
export async function openPendingOutbox(db: OutboxDeletionCancelDb, organizationId: string): Promise<OpenedPendingOutbox> {
  const rows = await db.notificationOutbox.findMany({ where: { organizationId, status: "pending" }, select: { id: true, payload: true } })
  const opened: OpenedPendingOutbox = []
  for (const row of rows) {
    try {
      opened.push({ id: row.id, payload: openPayload(row.payload) })
    } catch {
      // key rotated away since this row was sealed: never touched here, the cron's own retry path handles it
    }
  }
  return opened
}

/**
 * Cancels pending outbox rows addressed to the member about to be deleted, returns their ids.
 * Safe to call more than once (a row already cancelled is no longer "pending"). `pending` is the
 * batch's rows opened once by openPendingOutbox; read here when not given.
 */
export async function cancelOutboxForDeletedMember(db: OutboxDeletionCancelDb, organizationId: string, member: DeletedMemberIdentity, pending?: OpenedPendingOutbox): Promise<string[]> {
  const candidates = pending ?? await openPendingOutbox(db, organizationId)
  const toCancel = candidates.filter((row) => matchesAbsorbedRecipient(row.payload, member)).map((row) => row.id)
  if (toCancel.length > 0) {
    await db.notificationOutbox.updateMany({ where: { id: { in: toCancel } }, data: { status: "cancelled", lastError: MEMBER_DELETED_CANCEL_REASON, deliveryNotBefore: null } })
    // No longer pending: the batch's next member never sees these rows again.
    if (pending) {
      const gone = new Set(toCancel)
      for (let i = pending.length - 1; i >= 0; i--) if (gone.has(pending[i].id)) pending.splice(i, 1)
    }
  }
  return toCancel
}
