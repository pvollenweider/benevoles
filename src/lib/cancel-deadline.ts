// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { toMin, toMinEnd } from "./gantt-utils"
import { localDateTimeToUtc } from "./time-zone"
import { contactText, onSiteContact, telHref, type ShiftInfo, type ShiftInfoTexts } from "./shift-info"

/**
 * Volunteer self-cancellation (#946). Pure (no Prisma): shared by the DELETE route (the source of
 * truth), the personal page, the public event page, the emails and the event settings form.
 *
 * - Every event, by default: a volunteer can cancel by themself until their shift starts, never
 *   after (a started or ended shift can't be withdrawn from the personal link any more).
 * - Optional per event: an earlier deadline, N days and/or hours before each shift's start, for a
 *   confirmed place only. Days are calendar days in the organisation's zone (the same wall-clock
 *   time, across a daylight-saving change), hours a duration on top.
 * - A waitlist entry, an offered spot and a pending request hold no confirmed place: they can be
 *   left until the shift starts, whatever the earlier deadline.
 * - Removal by an admin or owner is never limited by any of this.
 */

export const CANCEL_DEADLINE_DAYS_MAX = 60
export const CANCEL_DEADLINE_HOURS_MAX = 23

/** The event's setting: both null (or 0) = until the shift starts. */
export type CancelDeadlineSetting = { cancelDeadlineDays?: number | null; cancelDeadlineHours?: number | null }

/** A shift's calendar day (midnight UTC, as stored, or its ISO string) and wall-clock times. */
export type ShiftWhen = { date: Date | string; startTime: string; endTime?: string }

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

const whole = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)

/** Whether the event sets a deadline earlier than the shift's start. */
export function hasEarlierDeadline(s: CancelDeadlineSetting | null | undefined): boolean {
  return whole(s?.cancelDeadlineDays) + whole(s?.cancelDeadlineHours) > 0
}

const dayOf = (date: Date | string) => {
  const d = typeof date === "string" ? new Date(date) : date
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`

/** The real instant a shift starts, in the organisation's zone. */
export function shiftStartsAt(shift: ShiftWhen, timeZone: string): Date {
  return localDateTimeToUtc(dayOf(shift.date), shift.startTime, timeZone)
}

/** The real instant a shift ends: an end before its start is the next morning (22:00 to 02:00). */
export function shiftEndsAt(shift: ShiftWhen, timeZone: string): Date {
  if (!shift.endTime) return shiftStartsAt(shift, timeZone)
  return localDateTimeToUtc(dayOf(shift.date), clock(toMinEnd(shift.endTime, shift.startTime)), timeZone)
}

/**
 * The last instant a confirmed volunteer can cancel by themself: the shift's start, or the
 * earlier deadline the event sets. « 2 days » is the same wall-clock time two calendar days before.
 */
export function selfCancelDeadline(shift: ShiftWhen, setting: CancelDeadlineSetting | null | undefined, timeZone: string): Date {
  const days = whole(setting?.cancelDeadlineDays)
  const hours = whole(setting?.cancelDeadlineHours)
  if (days === 0 && hours === 0) return shiftStartsAt(shift, timeZone)
  const day = new Date(dayOf(shift.date).getTime() - days * DAY_MS)
  return new Date(localDateTimeToUtc(day, clock(toMin(shift.startTime)), timeZone).getTime() - hours * HOUR_MS)
}

export type SelfCancelReason = "started" | "ended" | "deadline"

export type SelfCancelState =
  /** `deadline`: the earlier deadline that applies to this registration, else null (until the start). */
  | { allowed: true; deadline: Date | null }
  | { allowed: false; reason: SelfCancelReason }

/**
 * Whether the volunteer can still cancel this registration by themself at `now`. Refused from the
 * shift's start (« ended » once it is over too); a confirmed place (`active`) is also refused from
 * the event's earlier deadline. Other live statuses (waiting, offered, requested) only stop at the start.
 */
export function selfCancelState(input: {
  status: string
  shift: ShiftWhen
  setting?: CancelDeadlineSetting | null
  timeZone: string
  now: Date
}): SelfCancelState {
  const { status, shift, setting, timeZone, now } = input
  const t = now.getTime()
  if (t >= shiftStartsAt(shift, timeZone).getTime()) {
    return { allowed: false, reason: t >= shiftEndsAt(shift, timeZone).getTime() ? "ended" : "started" }
  }
  if (status !== "active" || !hasEarlierDeadline(setting)) return { allowed: true, deadline: null }
  const deadline = selfCancelDeadline(shift, setting, timeZone)
  return t >= deadline.getTime() ? { allowed: false, reason: "deadline" } : { allowed: true, deadline }
}

// ── Late withdrawals ───────────────────────────────────────────────────────

/** A withdrawal this close to the shift's start is urgent: told at once, not grouped (#946). */
export const LATE_WITHDRAWAL_MS = 24 * HOUR_MS

/** Whether a withdrawal at `now` is « de dernière minute »: less than 24 hours before the start. */
export function isLateWithdrawal(shiftStart: Date, now: Date): boolean {
  const left = shiftStart.getTime() - now.getTime()
  return left > 0 && left < LATE_WITHDRAWAL_MS
}

// ── Words ───────────────────────────────────────────────────────────────────

/** The sentence of messages/fr/shared/common.json, as `TimeTexts` in spoken-time.ts. */
export type MomentTexts = (key: "moment", values: { day: string; time: string }) => string

/** « samedi 4 juillet à 08:00 », in the organisation's zone. */
export function deadlineMoment(t: MomentTexts, at: Date, timeZone: string): string {
  return t("moment", {
    day: dateText(at, currentLocale(), { timeZone, weekday: "long", day: "numeric", month: "long" }),
    time: dateText(at, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit" }),
  })
}

export type CancelContact = { label: string; text: string; href?: string }

/** The contacts' labels in the page's language; `organisation` is « Contacter Les Amis du Parc ». */
export type CancelContactTexts = Pick<ShiftInfoTexts, "leader" | "leaders" | "contact" | "dayContact"> & { organisation: string }

/**
 * Whom to tell when the volunteer can't cancel online any more (#946), in this order: the role's
 * sector leaders (by name only, #560), the shift's or the day-of contact, the organisation's email.
 * Only what the personal page already has: a waitlist entry or a pending request gets the email.
 */
export function cancelContacts(info: ShiftInfo, contactEmail: string | null | undefined, texts: CancelContactTexts): CancelContact[] {
  const out: CancelContact[] = []
  const leaders = (info.sectorLeaderNames ?? []).map((n) => n.trim()).filter(Boolean)
  if (leaders.length) out.push({ label: leaders.length > 1 ? texts.leaders : texts.leader, text: leaders.join(", ") })
  const onSite = onSiteContact(info)
  if (onSite) out.push({ label: onSite.kind === "shift" ? texts.contact : texts.dayContact, text: contactText(onSite), ...(onSite.phone ? { href: telHref(onSite.phone) } : {}) })
  const email = contactEmail?.trim()
  if (email) out.push({ label: texts.organisation, text: email, href: `mailto:${email}` })
  return out
}

// ── Settings form and API ───────────────────────────────────────────────────

/** The form's choice: until the start, or an earlier deadline typed as days and hours. */
export type CancelDeadlineForm = { mode: "start" | "before"; days: string; hours: string }

export function cancelDeadlineFormFrom(s: CancelDeadlineSetting | null | undefined): CancelDeadlineForm {
  const days = whole(s?.cancelDeadlineDays)
  const hours = whole(s?.cancelDeadlineHours)
  return days || hours ? { mode: "before", days: days ? String(days) : "", hours: hours ? String(hours) : "" } : { mode: "start", days: "", hours: "" }
}

/** The fields to correct; the form writes the sentences (view `eventForm`, `cancellation.errors`). */
export type CancelDeadlineErrors = { days?: true; hours?: true; total?: true }

const parseCount = (raw: string): number | null => (raw.trim() === "" ? 0 : /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : null)

/** Field errors of the form; empty when it can be saved. An empty field counts as 0. */
export function cancelDeadlineFormErrors(f: CancelDeadlineForm): CancelDeadlineErrors {
  if (f.mode === "start") return {}
  const errors: CancelDeadlineErrors = {}
  const days = parseCount(f.days)
  const hours = parseCount(f.hours)
  if (days === null || days > CANCEL_DEADLINE_DAYS_MAX) errors.days = true
  if (hours === null || hours > CANCEL_DEADLINE_HOURS_MAX) errors.hours = true
  if (!errors.days && !errors.hours && days === 0 && hours === 0) errors.total = true
  return errors
}

/** The body fields for a valid form; null while it has errors (nothing is sent for them). */
export function cancelDeadlinePayload(f: CancelDeadlineForm): { cancelDeadlineDays: number | null; cancelDeadlineHours: number | null } | null {
  if (f.mode === "start") return { cancelDeadlineDays: null, cancelDeadlineHours: null }
  if (Object.keys(cancelDeadlineFormErrors(f)).length > 0) return null
  return { cancelDeadlineDays: parseCount(f.days) || null, cancelDeadlineHours: parseCount(f.hours) || null }
}
