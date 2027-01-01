// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Notifications shared by several routes, built in one place so each route sends the same email:
 * the member invitation (invite, reminder, test email), the sign-up confirmation, and the admin
 * notification of a new sign-up, which also applies the organization's email settings and falls
 * back to ADMIN_NOTIFICATION_EMAIL when the organization has no active admin.
 * The sign-up ones take a `send` (sendNotification or an outbox collector, #293) so the public sign-up
 * can queue them in its transaction; the invitation has a payload builder for the outbox (#1105).
 */

import { sameSpoken, spoken } from "@/lib/notifications/spoken-fields"
import type { SignupAbsence } from "@/lib/volunteer-absence-copy"
import { env } from "./env"
import { parseNotificationSettings } from "./notification-settings"
import { prisma } from "./prisma"
import { sendNotification, type Send } from "./notifications"
import type { NotificationPayload } from "./notifications/types"
import type { ShiftInfo } from "./shift-info"
import { ORG_ACCOUNT_ROLE_WHERE } from "./permissions"

type RegistrationEmailData = {
  /** `Event.kind` (#2049). */
  eventKind: string
  to: string
  volunteerName: string
  eventTitle: string
  /** The event's id and each shift's poste: the page links (#1324) are resolved at send time. */
  eventId: string
  shifts: ({ label: string; roleName: string; date: string; startTime: string; endTime: string } & ShiftInfo)[]
  editToken: string
  orgSlug?: string
  confirmationMessage?: string
  /** The event's self-cancellation deadline in one sentence (#946), when it sets an earlier one. */
  cancelNotice?: string | null
  /** A sign-up during the person's absence (#1923): what the reminder says. */
  absence?: SignupAbsence | null
  /** For the SMTP delivery outcome (#598); nullable, same as the payload field. */
  volunteerId?: string | null
  organizationId?: string | null
}

export async function sendConfirmationEmail(data: RegistrationEmailData, send: Send = sendNotification) {
  await send({
    kind: "registration_confirmation",
    recipient: { email: data.to, name: data.volunteerName },
    volunteerId: data.volunteerId,
    organizationId: data.organizationId,
    eventKind: data.eventKind,
    data: {
      volunteerName: data.volunteerName,
      eventTitle: data.eventTitle,
      eventId: data.eventId,
      shifts: data.shifts,
      editToken: data.editToken,
      orgSlug: data.orgSlug,
      confirmationMessage: data.confirmationMessage,
      ...(data.cancelNotice ? { cancelNotice: data.cancelNotice, ...sameSpoken(data) } : {}),
      ...(data.absence ? { absence: data.absence } : {}),
    },
  })
}

export type MemberInviteEmailData = {
  /** `Event.kind` (#2049). */
  eventKind: string
  to: string
  memberName: string
  organizationName: string
  /** The organisation's word for the people who sign up (#1919). */
  registrantWord: string
  eventTitle: string
  eventDate: Date
  eventLocation: string | null
  orgSlug: string
  eventSlug: string
  message: string | null
  token: string
  /** For the SMTP delivery outcome (#598); nullable (the invitations test email has none). */
  volunteerId?: string | null
  organizationId?: string | null
}

/**
 * The member invitation email (#1105): sent through the outbox by the invitation and reminder
 * routes (`dedupeKey` set), directly by the test email and the link re-sends. Its `token` is the
 * clear invite token the link needs; in the outbox it is sealed with the rest of the payload.
 */
export function memberInvitePayload(data: MemberInviteEmailData, dedupeKey?: string): NotificationPayload {
  return {
    kind: "member_invite",
    recipient: { email: data.to, name: data.memberName },
    ...(dedupeKey ? { dedupeKey } : {}),
    volunteerId: data.volunteerId,
    organizationId: data.organizationId,
    eventKind: data.eventKind,
    data: {
      memberName: data.memberName,
      organizationName: data.organizationName,
      registrantWord: data.registrantWord,
      eventTitle: data.eventTitle,
      ...spoken({ eventDate: ["day", data.eventDate] }),
      eventLocation: data.eventLocation,
      orgSlug: data.orgSlug,
      eventSlug: data.eventSlug,
      message: data.message,
      token: data.token,
    },
  }
}

export async function sendMemberInvite(data: MemberInviteEmailData) {
  return sendNotification(memberInvitePayload(data))
}

export async function sendAdminNotification(data: {
  organizationId: string
  eventTitle: string
  volunteerName: string
  volunteerEmail: string
  shifts: { label: string; roleName: string; date: string; startTime: string; endTime: string }[]
}, send: Send = sendNotification) {
  const { organizationId, ...templateData } = data

  // Switched off in the organization's notification settings (#381): nothing to send.
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { notificationSettings: true } })
  if (!parseNotificationSettings(org?.notificationSettings).signupAdminEmail) return

  // The organisation's administrators only: never a front-desk account (#1142).
  const orgAdmins = await prisma.adminUser.findMany({
    where: { organizationId, isActive: true, ...ORG_ACCOUNT_ROLE_WHERE },
    select: { email: true, name: true },
  })

  // Fall back to the global notification address only when the org has no
  // active admin on record — orgAdmins is the source of truth otherwise, so
  // cross-org leakage to a single shared inbox can't happen.
  const recipients = orgAdmins.length > 0
    ? orgAdmins
    : env.ADMIN_NOTIFICATION_EMAIL
      ? [{ email: env.ADMIN_NOTIFICATION_EMAIL, name: "Admin" }]
      : []

  await Promise.all(
    recipients.map((r) =>
      send({
        kind: "admin_notification",
        recipient: { email: r.email, name: r.name },
        data: templateData,
      })
    )
  )
}
