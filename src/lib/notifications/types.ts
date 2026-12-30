// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Notifications layer.
 *
 * Code calls `sendNotification(payload)` and never imports nodemailer directly: the email
 * channel (`channels/email.ts`) is the only place that talks to the SMTP server.
 */

export type NotificationKind =
  | "registration_confirmation"
  | "signup_email_confirmation"
  | "member_invite"
  | "reminder_j2"
  | "reminder_j1"
  | "reminder_dd"
  | "reminder_rule"
  | "manual_reminder"
  | "shift_modified"
  | "shift_cancelled"
  | "registration_cancelled"
  | "admin_notification"
  | "admin_invite"
  | "admin_welcome"
  | "front_desk_invite"
  | "password_reset"
  | "waitlist_confirmation"
  | "waitlist_offered"
  | "sector_leader_invite"
  | "sector_leader_new_signup"
  | "sector_leader_withdrawal"
  | "product_update"
  | "registration_link_resend"
  | "org_personal_link"
  | "org_personal_link_renewed"
  | "targeted_message"
  | "registration_requested"
  | "registration_refused"
  | "registration_removed"
  | "registration_withdrawn"
  | "registration_restored"
  | "registration_added_by_organizer"
  | "release_available"
  | "addresses_to_verify_summary"
  | "address_to_verify_alert"
  | "past_event_notice"
  | "org_reactivation"
  | "org_inactivity_notice"
  | "org_inactivity_deactivated"
  | "open_shifts"
  | "replacement_call"
  | "operator_alert"
  | "signup_confirmation"
  | "signup_account_link"
  | "space_approved"
  | "milestone_owner_reminder"
  | "minimum_alert"
  | "answers_changed"
  | "sector_leader_answers_changed"
  | "shift_swap_applied"
  | "shift_swap_ended"
  | "shift_swap_offered"
  | "shift_swap_approval_needed"
  | "availability_request"
  | "availability_changed"
  | "series_recap"
  | "series_confirm"
  | "series_digest"
  | "absence_recorded"
  | "series_handover_offer"
  | "series_handover_done"
  | "series_handover_pending"
  | "series_handover_ended"
  | "series_handover_approval_needed"

/** Delivery attempts before the outbox gives up (5 min, 10, 20, 40, 80 between them). */
export const MAX_ATTEMPTS = 6

export type Recipient = {
  email?: string | null
  phone?: string | null
  name?: string
}

/**
 * Payload of any notification. `data` carries the kind-specific
 * variables consumed by the template. The shape is loose on purpose:
 * each template knows its own contract.
 */
export type NotificationPayload<K extends NotificationKind = NotificationKind> = {
  kind: K
  recipient: Recipient
  /** The language of the emails already in the catalogue (src/i18n); French without it. */
  locale?: string
  /**
   * The kind of the event the email is about (`Event.kind`, #2049): an activity has its own texts.
   * Volunteering without it. templates-snapshot.test.ts finds an email that has such texts and is
   * prepared without its kind.
   */
  eventKind?: string
  /** Outbox only (#315): stored once per key, see NotificationOutbox.dedupeKey. */
  dedupeKey?: string
  /** Email Message-ID, stable per outbox row, so a re-send after a crash is the same message. */
  messageId?: string
  /** Organization the notification belongs to (#382); stored on the outbox row for the admin delivery page. */
  organizationId?: string | null
  /**
   * The member this notification is for (#598), when the recipient is one: nullable, since
   * admins, sector leaders and test emails have none. Used only to link a DeliveryOutcome row to
   * the member — never stored in the outbox payload's own PII beyond what it already carries.
   */
  volunteerId?: string | null
  /** The outbox row this send belongs to (#598), set by deliverOutbox; absent for synchronous sends. */
  outboxId?: string | null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>
}

/**
 * How a helper delivers a notification: sendNotification, or an outbox collector (#293).
 * `permanent` (#598): true when the failure is a permanent SMTP rejection — the outbox stops
 * retrying at once instead of spending ~2.5h on a backoff that can't succeed.
 */
/**
 * `recipientRejected`: the server refused the recipient's address itself (a mailbox or domain that
 * doesn't exist, src/lib/notifications/recipient-rejection.ts), always with `permanent: true`.
 */
export type Send = (payload: NotificationPayload) => Promise<{ ok: true } | { ok: false; reason: string; permanent?: boolean; recipientRejected?: true; blocked?: true; held?: true; retryAfterMs?: number }>
