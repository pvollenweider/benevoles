// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Notifications of a public sign-up (#293, #352), built into an outbox collector and returned as
 * payloads, each with its dedupe key (#315). The public registration route stores them in its
 * registration transaction, so the registrations and their notifications commit together.
 *
 * Server-only: the helpers read the organization's admins and sector leaders through Prisma.
 */

import { spoken } from "@/lib/notifications/spoken-fields"
import { sendAdminNotification, sendConfirmationEmail } from "./notification-helpers"
import type { NotificationPayload } from "./notifications"
import { collectNotifications } from "./notifications/outbox"
import { notifySectorLeadersOfSignup } from "./sector-leaders"
import { pickShiftInfo, type ShiftInfo } from "./shift-info"
import { type CancelDeadlineSetting } from "./cancel-deadline"
import { cancelDeadlineTexts } from "./cancel-deadline-answer"
import { cancelPolicySentence } from "./cancel-deadline-text"
import { prisma } from "./prisma"
import { absenceRanges } from "./volunteer-absence-db"
import { absenceDayKey } from "./volunteer-absence"
import { signupAbsence } from "./volunteer-absence-copy"

export type SignupShift = ShiftInfo & {
  id: string
  label: string
  roleName: string
  date: Date
  startTime: string
  endTime: string
}

export type SignupEvent = CancelDeadlineSetting & {
  id: string
  title: string
  kind: string
  organizationId: string
  organization: { name: string; slug: string }
  confirmationMessage: string | null
  latitude?: number | null
  longitude?: number | null
}

export type CreatedRegistration = { id: string; shiftId: string; status: string; waitingPosition: number | null }

export type SignupNotificationInput = {
  event: SignupEvent
  /** The shifts asked for, in the order of the sign-up. */
  shifts: SignupShift[]
  volunteer: { id: string; email: string; firstName: string; lastName: string }
  /** The registrations just created, in the order of `shifts`. */
  registrations: CreatedRegistration[]
  /** Clear registration token per shift id (#290); the first registration's opens the management page. */
  tokens: Map<string, string>
  /**
   * The volunteer already held a place or a request on the event (#1191, `groupsConfirmation`):
   * the confirmation of the active places is left out here, queued grouped by the caller instead.
   */
  groupedConfirmation?: boolean
}

/**
 * Confirmation (active places, unless grouped: #1191), request acknowledgement (#484), admin
 * notification, sector leaders (not for requests, #484) and waitlist confirmations, in that order.
 */
export async function buildSignupNotifications(
  input: SignupNotificationInput,
): Promise<(NotificationPayload & { dedupeKey: string })[]> {
  const { event, shifts, registrations, tokens } = input
  const { id: volunteerId, email, firstName, lastName } = input.volunteer
  const editToken = tokens.get(registrations[0].shiftId)!
  const waitlistRegs = registrations.filter((r) => r.status === "waiting")
  const activeRegs = registrations.filter((r) => r.status === "active")
  const requestedRegs = registrations.filter((r) => r.status === "requested")

  const shiftData = (regs: CreatedRegistration[]) => shifts
    .filter((s) => regs.some((r) => r.shiftId === s.id))
    .map((s) => ({
      label: s.label,
      roleName: s.roleName,
      ...spoken({ date: ["numericDay", s.date] }),
      startTime: s.startTime,
      endTime: s.endTime,
      ...pickShiftInfo(s, event),
    }))
  const activeShiftData = shiftData(activeRegs)
  // A sign-up on days the person said they would be away (#1923) stands; each email recalls it,
  // in the words of what was recorded (a place, a request, the waiting list).
  const firstDay = shifts.reduce<Date | null>((min, s) => (!min || s.date < min ? s.date : min), null)
  const away = firstDay ? await absenceRanges(prisma, volunteerId, firstDay) : []
  const absence = (list: "held" | "waiting", regs: CreatedRegistration[]) =>
    signupAbsence({ [list]: shifts.filter((s) => regs.some((r) => r.shiftId === s.id)).map((s) => absenceDayKey(s.date)) }, away, event.organization.name)
  const outbox = collectNotifications()
  if (activeRegs.length > 0 && !input.groupedConfirmation) {
    await sendConfirmationEmail({
      to: email,
      volunteerName: `${firstName} ${lastName}`,
      eventKind: event.kind,
      eventTitle: event.title,
      eventId: event.id,
      shifts: activeShiftData,
      editToken,
      orgSlug: event.organization.slug,
      confirmationMessage: event.confirmationMessage ?? undefined,
      cancelNotice: cancelPolicySentence(cancelDeadlineTexts, event, event.organization.name),
      absence: absence("held", activeRegs),
      volunteerId,
      organizationId: event.organizationId,
    }, outbox.send)
  }
  // Sign-up approval (#484): a request is not a place, and the email says so.
  if (requestedRegs.length > 0) {
    await outbox.send({
      kind: "registration_requested",
      recipient: { email, name: `${firstName} ${lastName}` },
      volunteerId,
      organizationId: event.organizationId,
      data: {
        volunteerName: `${firstName} ${lastName}`,
        eventTitle: event.title,
        shifts: shiftData(requestedRegs).map(({ label, date, startTime, endTime }) => ({ label, date, startTime, endTime })),
        editToken,
        orgSlug: event.organization.slug,
        ...(absence("held", requestedRegs) ? { absence: absence("held", requestedRegs) } : {}),
      },
    })
  }
  await sendAdminNotification({
    organizationId: event.organizationId,
    eventTitle: event.title,
    volunteerName: `${firstName} ${lastName}`,
    volunteerEmail: email,
    shifts: shifts.map((s) => ({
      label: s.label,
      roleName: s.roleName,
      ...spoken({ date: ["numericDay", s.date] }),
      startTime: s.startTime,
      endTime: s.endTime,
    })),
  }, outbox.send)
  // Sector leaders hear of a request once it is accepted (#484).
  for (const shift of shifts.filter((s) => !requestedRegs.some((r) => r.shiftId === s.id))) {
    await notifySectorLeadersOfSignup({
      eventId: event.id,
      eventTitle: event.title,
      eventKind: event.kind,
      orgSlug: event.organization.slug,
      volunteerName: `${firstName} ${lastName}`,
      shift,
    }, outbox.send)
  }

  // Waitlist confirmation for waiting registrations
  for (const wr of waitlistRegs) {
    const shift = shifts.find((s) => s.id === wr.shiftId)
    if (!shift) continue
    await outbox.send({
      kind: "waitlist_confirmation",
      recipient: { email, name: `${firstName} ${lastName}` },
      volunteerId,
      organizationId: event.organizationId,
      data: {
        volunteerName: `${firstName} ${lastName}`,
        eventTitle: event.title,
        shiftLabel: shift.label,
        ...spoken({ shiftDate: ["day", shift.date] }),
        shiftStart: shift.startTime,
        shiftEnd: shift.endTime,
        waitingPosition: wr.waitingPosition ?? 1,
        orgSlug: event.organization.slug,
        ...(absence("waiting", [wr]) ? { absence: absence("waiting", [wr]) } : {}),
      },
    })
  }

  // One key per notification of this sign-up (#315): a repeated enqueue stores it once.
  return outbox.payloads.map((p) => ({
    ...p,
    dedupeKey: `${p.kind}:${registrations[0].id}:${p.recipient.email ?? ""}`,
  }))
}
