// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Three-step event creation (#401): information, roles and shifts, review and publication. The
 * steps are the existing pages with a step indicator and a « Continuer » link, so leaving the
 * assistant at any point just means using the full interface. Pure helpers, used by the pages.
 */

import { currentLocale } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { coordinatesOf } from "./map-link"
import { EMAIL_SETTINGS_HREF, remindersState, type CustomReminderRule, type RemindersFacts } from "./automatic-reminders"
import { eventUsesCustomReminderRules } from "./reminder-rules"
import { formatMoment, registrationState } from "./registration-window"
import type { StaffingSummary } from "./staffing"
import { localDateTimeToUtc } from "./time-zone"

/** Their names are in the catalogue (eventWizard, « names »). */
export const WIZARD_STEPS = [
  { n: 1, name: "info" },
  { n: 2, name: "shifts" },
  { n: 3, name: "review" },
] as const

export type WizardStep = (typeof WIZARD_STEPS)[number]["n"]

/** Where each step lives; step 1 has no event yet. */
export function wizardHrefs(eventId: string | null) {
  return {
    1: eventId ? `/admin/events/${eventId}/edit?wizard=1` : "/admin/events/new",
    2: eventId ? `/admin/events/${eventId}/shifts?wizard=1` : "/admin/events/new",
    3: eventId ? `/admin/events/${eventId}/review` : "/admin/events/new",
    exit: eventId ? `/admin/events/${eventId}` : "/admin/events",
  }
}

export type ReviewFacts = {
  id: string
  title: string
  startDate: string
  endDate: string
  location: string | null
  confirmationMessage: string | null
  publicInstructions: string | null
  publicStatus: string
  shiftCount: number
  roleCount: number
  capacity: number
  leaderCount: number
  /** Practical info of the shifts (#397), from `practicalInfoGaps`. Absent: no item. */
  practicalInfo?: PracticalInfoGaps
  /** Registration window (#463), read at `now` in the organization's time zone. Absent: no item. */
  registration?: { registrationsOpen: boolean; opensAt: Date | null; closesAt: Date | null; timeZone: string; now: Date }
  /** Automatic reminders (#381); only worth an item when a shift is still to come. Absent: no item. */
  reminders?: RemindersFacts
  /** Coverage of the shifts (#394), shown once the event is published. Absent: no item. */
  coverage?: Pick<StaffingSummary, "totals" | "underfilled">
}

/**
 * One line of the review. `href` is where it is fixed (no link when nothing in the interface
 * changes it); `action` names the link when « Modifier / Compléter / Ajouter » would not fit;
 * `warn` marks a non-blocking point worth checking (« À vérifier »), as opposed to an optional
 * field left empty (« Facultatif »).
 */
export type ReviewCheck = { id: string; label: string; ok: boolean; required: boolean; warn?: boolean; href?: string; action?: string; hint?: string }

export type PracticalInfoGaps = {
  shifts: number
  /** Shifts with neither a meeting point of their own nor an event place to fall back on. */
  noPlace: number
  /** Shifts without a contact person (name or phone) while the event has no day-of contact (#560) to fall back on. */
  noContact: number
  /** Shifts missing both. */
  noPlaceNorContact: number
  /** Shifts missing at least one. */
  incomplete: number
}

type PracticalShift = { locationDetails?: string | null; contactName?: string | null; contactPhone?: string | null; latitude?: number | null; longitude?: number | null }
type PracticalEvent = { location?: string | null; latitude?: number | null; longitude?: number | null; dayContactName?: string | null; dayContactPhone?: string | null }

const filled = (v: string | null | undefined) => !!v?.trim()

/**
 * Which shifts lack what volunteers need on the day (#397, #565). The event's place (text or
 * coordinates) counts as every shift's place, its day-of contact (#560) as every shift's contact.
 */
export function practicalInfoGaps(shifts: PracticalShift[], event: PracticalEvent): PracticalInfoGaps {
  const eventPlace = filled(event.location) || !!coordinatesOf(event)
  const eventContact = filled(event.dayContactName) || filled(event.dayContactPhone)
  const gaps = { shifts: shifts.length, noPlace: 0, noContact: 0, noPlaceNorContact: 0, incomplete: 0 }
  for (const s of shifts) {
    const place = eventPlace || filled(s.locationDetails) || !!coordinatesOf(s)
    const contact = eventContact || filled(s.contactName) || filled(s.contactPhone)
    if (!place) gaps.noPlace++
    if (!contact) gaps.noContact++
    if (!place && !contact) gaps.noPlaceNorContact++
    if (!place || !contact) gaps.incomplete++
  }
  return gaps
}

/** Whether any shift starts after `now` (local date and start time in the organization's zone). */
export function hasUpcomingShift(shifts: { date: string; startTime: string }[], now: Date, timeZone: string): boolean {
  return shifts.some((s) => localDateTimeToUtc(new Date(`${s.date}T00:00:00Z`), s.startTime, timeZone).getTime() > now.getTime())
}

type Texts = ReturnType<typeof useTranslations<"eventReview">>

function practicalInfoCheck(t: Texts, g: PracticalInfoGaps, base: string): ReviewCheck {
  const href = `${base}/shifts`
  if (g.incomplete === 0) return { id: "practical-info", label: t("point.practical.ok"), ok: true, required: false, href }
  const missing = g.noPlaceNorContact === g.incomplete ? "neither" : g.noPlace === 0 ? "noContact" : g.noContact === 0 ? "noPlace" : "either"
  return {
    id: "practical-info", label: t(`point.practical.${missing}`, { count: g.incomplete }), ok: false, required: false, warn: true, href,
    hint: g.noContact > 0 ? t("point.practical.contactHint") : t("point.practical.hint"),
  }
}

function registrationCheck(t: Texts, r: NonNullable<ReviewFacts["registration"]>, published: boolean, base: string): ReviewCheck {
  // A draft is read as if it were published: what volunteers will meet once it is.
  const state = registrationState({ publicStatus: "published", registrationsOpen: r.registrationsOpen, registrationOpensAt: r.opensAt, registrationClosesAt: r.closesAt }, r.now)
  const common = { id: "registration", required: false, href: `${base}/edit#event-registrations-open`, action: t("check.edit") }
  const moment = (d: Date) => ({ moment: formatMoment(t, d, r.timeZone) })
  if (state.open) {
    const label = state.closesAt
      ? t(published ? "point.registration.openUntil" : "point.registration.willOpenUntil", moment(state.closesAt))
      : t(published ? "point.registration.open" : "point.registration.willOpen")
    return { ...common, label, ok: true }
  }
  switch (state.reason) {
    case "not_yet":
      return { ...common, label: t("point.registration.opensOn", moment(state.opensAt!)), ok: true }
    case "ended":
      return { ...common, label: t("point.registration.ended", moment(state.closesAt!)), ok: false, warn: true, hint: t("point.registration.endedHint") }
    default:
      return {
        ...common, label: t("point.registration.closed"), ok: false, warn: true,
        hint: state.opensAt && state.opensAt.getTime() > r.now.getTime()
          ? t("point.registration.uncheckedHint", moment(state.opensAt))
          : t(published ? "point.registration.closedHint" : "point.registration.closedDraftHint"),
      }
  }
}

/** The enabled delays, in the event's order: « 7 jours avant et 2 heures avant ». */
export function reminderDelays(t: Texts, rules: readonly CustomReminderRule[]): string {
  const delays = rules.filter((rule) => rule.enabled).map((rule) => t(rule.unit === "days" ? "point.reminders.before.days" : "point.reminders.before.hours", { count: rule.value }))
  return delays.length > 1 ? t("point.reminders.and", { first: delays.slice(0, -1).join(", "), last: delays[delays.length - 1] }) : delays[0] ?? ""
}

function remindersCheck(t: Texts, r: NonNullable<ReviewFacts["reminders"]>, base: string): ReviewCheck {
  const settings = { href: EMAIL_SETTINGS_HREF, action: t("point.reminders.settings") }
  const own = { href: `${base}/message#event-reminder-rules`, action: t("check.edit") }
  const state = remindersState(r)
  switch (state.kind) {
    case "no-upcoming-shift": // never reached: the item is only listed while a shift is to come
    case "event-off":
      return {
        id: "reminders", label: t("point.reminders.eventOff"), ok: false, required: false, warn: true,
        href: `${base}/edit#event-reminders`, action: t("check.edit"),
        hint: t(eventUsesCustomReminderRules(r.customRules ?? []) ? "point.reminders.eventOffCustomHint" : "point.reminders.eventOffHint"),
      }
    case "on":
      return { id: "reminders", label: t("point.reminders.on"), ok: true, required: false, ...settings }
    case "org-off":
      return { id: "reminders", label: t("point.reminders.orgOff"), ok: false, required: false, warn: true, ...settings, hint: t("point.reminders.orgOffHint") }
    case "partly-off":
      return {
        id: "reminders", label: t("point.reminders.partlyOff"), ok: false, required: false, warn: true, ...settings,
        hint: t("point.reminders.partlyOffHint", { list: state.on.map((k) => t(`point.reminders.kinds.${k}`)).join(", ") }),
      }
    case "custom":
      return { id: "reminders", label: t("point.reminders.custom", { delays: reminderDelays(t, r.customRules ?? []) }), ok: true, required: false, ...own }
    case "custom-off":
      return { id: "reminders", label: t("point.reminders.customOff"), ok: false, required: false, warn: true, ...own, hint: t("point.reminders.customOffHint") }
  }
}

function coverageCheck(t: Texts, c: NonNullable<ReviewFacts["coverage"]>, base: string): ReviewCheck {
  const { active, capacity } = c.totals
  const incomplete = c.underfilled.length
  return {
    id: "coverage", ok: incomplete === 0, required: false, warn: incomplete > 0, href: `${base}/staffing`, action: t("point.coverage.action"),
    label: incomplete === 0 ? t("point.coverage.full", { active, capacity }) : t("point.coverage.incomplete", { active, capacity, incomplete }),
  }
}

/** What to look at before publishing, required first. */
export function reviewChecks(t: Texts, f: ReviewFacts): ReviewCheck[] {
  const base = `/admin/events/${f.id}`
  const days = Math.round((Date.parse(f.endDate) - Date.parse(f.startDate)) / 86_400_000) + 1
  const published = f.publicStatus === "published"
  const archived = f.publicStatus === "archived"
  const place = f.location?.trim()
  const start = dateText(new Date(`${f.startDate}T00:00:00Z`), currentLocale(), { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })
  const confirmation = !!f.confirmationMessage?.trim()
  const instructions = !!f.publicInstructions?.trim()
  return [
    { id: "dates", label: t("point.dates", { days: Math.max(1, days), start }), ok: Date.parse(f.endDate) >= Date.parse(f.startDate), required: true, href: `${base}/edit` },
    {
      id: "shifts",
      label: f.shiftCount > 0 ? t("point.shifts", { shifts: f.shiftCount, roles: f.roleCount, capacity: f.capacity }) : t("point.noShift"),
      ok: f.shiftCount > 0, required: true, href: `${base}/shifts?wizard=1`,
      hint: f.shiftCount > 0 ? undefined : t("point.noShiftHint"),
    },
    { id: "location", label: place ? t("point.location", { place }) : t("point.noLocation"), ok: !!place, required: false, href: `${base}/edit`, hint: t("point.locationHint") },
    {
      id: "confirmation", label: t(confirmation ? "point.confirmation" : "point.noConfirmation"),
      ok: confirmation, required: false, href: `${base}/edit`, hint: t("point.confirmationHint"),
    },
    {
      id: "instructions", label: t(instructions ? "point.instructions" : "point.noInstructions"),
      ok: instructions, required: false, href: `${base}/edit`, hint: t("point.instructionsHint"),
    },
    {
      id: "leaders", label: f.leaderCount > 0 ? t("point.leaders", { count: f.leaderCount }) : t("point.noLeader"),
      ok: f.leaderCount > 0, required: false, href: `${base}/sector-leaders`, hint: t("point.leadersHint"),
    },
    // Non-blocking items (#565), each only when what it checks applies to the event.
    ...(f.practicalInfo && f.practicalInfo.shifts > 0 ? [practicalInfoCheck(t, f.practicalInfo, base)] : []),
    ...(f.registration && !archived ? [registrationCheck(t, f.registration, published, base)] : []),
    ...(f.reminders && f.reminders.upcomingShifts && !archived ? [remindersCheck(t, f.reminders, base)] : []),
    ...(f.coverage && published && f.coverage.totals.shifts > 0 ? [coverageCheck(t, f.coverage, base)] : []),
  ]
}

export function canPublish(checks: ReviewCheck[]): boolean {
  return checks.filter((c) => c.required).every((c) => c.ok)
}
