// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import { dayKey } from "@/lib/registration-series"
import { createSeries, seriesOrigin } from "@/lib/registration-series-page"
import { materializeSeries } from "@/lib/registration-series-server"
import { sendSeriesRecap } from "@/lib/registration-series-job"
import { SERIES_LEASE_MS } from "@/lib/registration-series-lease"
import { reportError } from "@/lib/report-error"
import type { NotificationPayload } from "@/lib/notifications/types"

/**
 * « Venir chaque mardi » ticked on the public form (#1921). The server never trusts the form for
 * the rule: it takes the selected shifts the box was ticked for, and reads their rule and slot.
 *
 * - The address is proven (personal link, invite): the series is created once the sign-up is
 *   committed, from the registration just made, as from the personal page.
 * - The address is confirmed by email: the series is stored pending with the request, produces
 *   nothing, and becomes active in the confirmation's own transaction; its dates are produced right
 *   after, and told by the recap email. An expired or replaced request stops it.
 * - Neither: nothing is stored. A separate email asks the owner of the address to confirm, with a
 *   link to their personal page that opens the series panel of the registration just made; only
 *   its « M'inscrire » button signs them up (a link opened by a mail scanner changes nothing).
 */

type Tx = Prisma.TransactionClient

/** At most this many series from one form: one per rule and slot ticked. */
export const SIGNUP_SERIES_MAX = 10

export type SeriesSlot = { shiftId: string; ruleId: string; startTime: string; day: Date }

/** The rule and slot of each ticked shift of this event that belongs to a rule, one per rule and slot. */
export async function seriesSlots(db: Pick<Tx, "shift">, eventId: string, shiftIds: string[]): Promise<SeriesSlot[]> {
  if (shiftIds.length === 0) return []
  const shifts = await db.shift.findMany({
    where: { id: { in: shiftIds.slice(0, SIGNUP_SERIES_MAX) }, eventId, recurrenceId: { not: null }, recurrence: { eventId } },
    select: { id: true, recurrenceId: true, startTime: true, date: true },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  })
  const seen = new Set<string>()
  const out: SeriesSlot[] = []
  for (const s of shifts) {
    const key = `${s.recurrenceId}|${s.startTime}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ shiftId: s.id, ruleId: s.recurrenceId!, startTime: s.startTime, day: s.date })
  }
  return out
}

/** Stored with an unconfirmed request, in its transaction: nothing produced, nothing blocked. */
export async function createPendingSeries(tx: Tx, input: {
  eventId: string; volunteerId: string; signupConfirmationId: string; slots: SeriesSlot[]
  charterAcceptedHash: string | null; charterAcceptedAt: Date | null
}): Promise<number> {
  if (input.slots.length === 0) return 0
  const { count } = await tx.registrationSeries.createMany({
    data: input.slots.map((s) => ({
      eventId: input.eventId, volunteerId: input.volunteerId, recurrenceId: s.ruleId, startTime: s.startTime,
      fromDay: new Date(dayKey(s.day)), status: "pending", source: "public_form",
      signupConfirmationId: input.signupConfirmationId,
      charterAcceptedHash: input.charterAcceptedHash, charterAcceptedAt: input.charterAcceptedAt,
    })),
  })
  return count
}

/**
 * The request is confirmed (inside its transaction, after its claim): its pending series become
 * active, leased so the hourly pass leaves them to the production that follows the commit. One
 * meeting an active series of the same person, rule and slot (made from their link meanwhile)
 * is stopped instead: the person's own choice stands. Returns the series to produce.
 */
export async function activatePendingSeries(tx: Tx, signupConfirmationId: string, now: Date): Promise<string[]> {
  const until = new Date(now.getTime() + SERIES_LEASE_MS)
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "RegistrationSeries" AS s
    SET "status" = 'active', "lastPassAt" = ${now}, "leaseUntil" = ${until}, "updatedAt" = ${now}
    WHERE s."signupConfirmationId" = ${signupConfirmationId} AND s."status" = 'pending'
      AND NOT EXISTS (
        SELECT 1 FROM "RegistrationSeries" AS o
        WHERE o."volunteerId" = s."volunteerId" AND o."recurrenceId" = s."recurrenceId"
          AND o."startTime" = s."startTime" AND o."status" = 'active'
      )
    RETURNING s."id"`
  await stopPendingSeries(tx, [signupConfirmationId], now)
  return rows.map((r) => r.id)
}

/** The requests expired or were replaced: their pending series end with them, in the same transaction. */
export async function stopPendingSeries(tx: Pick<Tx, "registrationSeries">, signupConfirmationIds: string[], now: Date): Promise<number> {
  if (signupConfirmationIds.length === 0) return 0
  const { count } = await tx.registrationSeries.updateMany({
    where: { signupConfirmationId: { in: signupConfirmationIds }, status: "pending" },
    data: { status: "stopped", stoppedAt: now },
  })
  return count
}

/**
 * After the confirmation's commit: the dates of the series it activated, then the recap email
 * (the confirmation email was queued before they existed). A failure leaves the series to the
 * hourly pass once its lease ends.
 */
export async function produceConfirmedSeries(ids: string[], signupConfirmationId: string, now: Date = new Date()): Promise<void> {
  for (const id of ids) {
    try {
      await materializeSeries(id, { now })
      // The dates the request itself held are in the confirmation email already: not told twice.
      await prisma.registrationSeriesDate.updateMany({
        where: { seriesId: id, notifiedAt: null, registration: { signupConfirmationId } },
        data: { notifiedAt: now },
      })
      await sendSeriesRecap(id, now, { first: true })
      await prisma.registrationSeries.updateMany({ where: { id }, data: { leaseUntil: null } })
    } catch (e) {
      reportError("registration_series.confirmed")(e)
    }
  }
}

/**
 * The address is proven and the sign-up committed: one series per ticked rule and slot, from the
 * registration just made on its shift (consent copied from it). Returns the dates the series hold
 * besides that one; a series the person already follows counts nothing.
 */
export async function createSeriesAtSignup(input: {
  eventId: string; volunteerId: string; registrations: { id: string; shiftId: string }[]; shiftIds: string[]; now?: Date
}): Promise<number> {
  const now = input.now ?? new Date()
  const who = { volunteerId: input.volunteerId, eventId: input.eventId }
  let dates = 0
  for (const slot of await seriesSlots(prisma, input.eventId, input.shiftIds)) {
    const reg = input.registrations.find((r) => r.shiftId === slot.shiftId)
    if (!reg) continue
    try {
      const origin = await seriesOrigin(who, reg.id)
      if (!origin) continue
      const created = await createSeries(who, origin, null, now)
      if (created.kind === "created") dates += created.result.dates.filter((d) => d.outcome !== "refused" && d.registrationId !== reg.id).length
    } catch (e) {
      reportError("registration_series.at_signup")(e)
    }
  }
  return dates
}

/** One slot of the confirmation email: the rule's rhythm and its own personal-page link. */
export type SeriesConfirmItem = {
  registrationId: string; editToken: string
  pattern: { weekdays: number[]; everyWeeks: number; monthWeeks: number[] }
  roleName: string; startTime: string; endTime: string; until: string
}

/**
 * « Venir chaque mardi » ticked without proof of the address: the email asking to confirm it, one
 * item per ticked rule and slot that this sign-up just placed (any live status), while the rule goes
 * on after that date. Built in the sign-up's transaction with its other emails; null if none.
 */
export async function seriesConfirmPayload(tx: Pick<Tx, "shift">, input: {
  eventId: string; eventTitle: string; orgSlug: string; organizationId: string
  volunteer: { id: string; email: string; firstName: string; lastName: string }
  registrations: { id: string; shiftId: string }[]; shiftIds: string[]; tokens: Map<string, string>
}): Promise<(NotificationPayload & { dedupeKey: string }) | null> {
  const slots = await seriesSlots(tx, input.eventId, input.shiftIds)
  if (slots.length === 0) return null
  const shifts = await tx.shift.findMany({
    where: { id: { in: slots.map((s) => s.shiftId) } },
    select: { id: true, date: true, startTime: true, endTime: true, roleName: true, recurrence: { select: { weekdays: true, everyWeeks: true, monthWeeks: true, untilDate: true } } },
  })
  const items: SeriesConfirmItem[] = []
  for (const slot of slots) {
    const reg = input.registrations.find((r) => r.shiftId === slot.shiftId)
    const shift = shifts.find((s) => s.id === slot.shiftId)
    const token = input.tokens.get(slot.shiftId)
    const rule = shift?.recurrence
    if (!reg || !shift || !rule || !token) continue
    // Nothing left to follow after this date: the rule ends with it.
    if (dayKey(shift.date) >= dayKey(rule.untilDate)) continue
    items.push({
      registrationId: reg.id, editToken: token,
      pattern: { weekdays: rule.weekdays, everyWeeks: rule.everyWeeks, monthWeeks: rule.monthWeeks },
      roleName: shift.roleName, startTime: shift.startTime, endTime: shift.endTime, until: dayKey(rule.untilDate),
    })
  }
  if (items.length === 0) return null
  const name = `${input.volunteer.firstName} ${input.volunteer.lastName}`
  return {
    kind: "series_confirm",
    locale: currentLocale(),
    recipient: { email: input.volunteer.email, name },
    volunteerId: input.volunteer.id,
    organizationId: input.organizationId,
    dedupeKey: `series_confirm:${items[0].registrationId}`,
    data: { volunteerName: name, eventTitle: input.eventTitle, orgSlug: input.orgSlug, items },
  }
}
