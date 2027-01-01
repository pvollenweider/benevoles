// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { replyText, type ReplyTexts } from "@/i18n/reply"
import type { useTranslations } from "next-intl"
import { shiftHours } from "@/i18n/format"
import type { SeriesPanelTexts } from "@/components/public/SeriesPanel"
import { seriesDay, seriesUntil, type PageSeries, type PageSeriesDate, type PreviewCounts, type SeriesOffer, type SeriesPattern } from "./registration-series-copy"
import type { Rhythm } from "./rhythm-texts"
import type { SeriesArrival } from "./series-arrival"

/**
 * Which sentence of messages/fr/personal/series.json « Mes inscriptions » says about a series of dates
 * (#1921, #648). The emails and the organiser's screens still read registration-series-copy.ts: a
 * test keeps the sentences they share the same.
 */
export type SeriesTexts = ReturnType<typeof useTranslations<"series">>

type Slot = { roleName: string; startTime: string; endTime: string }

/** « 7 avec une place libre, 1 complète »: only the parts that have dates. */
const listed = (parts: (string | false)[], separator: string) => parts.filter(Boolean).join(separator)

export const seriesActionText = (p: SeriesPattern, t: SeriesTexts, rhythm: Rhythm): string => t("action", { rhythm: rhythm(p) })
export const seriesStopLabelText = (p: SeriesPattern, t: SeriesTexts, rhythm: Rhythm): string => t("stop", { rhythm: rhythm(p) })

/** « de 17h à 20h », « de 22h à 2h le lendemain »: said to a screen reader where the page shows « 17h–20h ». */
export function seriesHoursText(s: Pick<Slot, "startTime" | "endTime">, t: SeriesTexts): string {
  const { nextDay, ...hours } = shiftHours(s.startTime, s.endTime)
  return t(nextDay ? "hoursNextDay" : "hours", hours)
}
export const seriesSlotText = (s: Slot, t: SeriesTexts): string => t("slot", { role: s.roleName, hours: seriesHoursText(s, t) })

export function seriesTitleText(p: SeriesPattern, roleName: string, t: SeriesTexts, rhythm: Rhythm): string {
  const title = t("title", { rhythm: rhythm(p), role: roleName })
  return title.charAt(0).toUpperCase() + title.slice(1)
}

const REASONS = ["full", "overlap", "role_limit", "workload", "minimum_age", "reserved", "assigned_only"] as const
const reasonText = (reason: string | null, t: SeriesTexts) => t(`reason.${REASONS.find((r) => r === reason) ?? "other"}`)

/** The state of one date as it is now: the registration's status wins over the outcome first written. */
export function seriesDateStateText(d: Pick<PageSeriesDate, "outcome" | "reason"> & { registration: Pick<NonNullable<PageSeriesDate["registration"]>, "status" | "waitingPosition" | "volunteerIsMine"> | null }, t: SeriesTexts): string {
  if (d.outcome === "refused") return t("state.refused", { reason: reasonText(d.reason, t) })
  const r = d.registration
  if (!r || !r.volunteerIsMine) return t("state.gone")
  if (r.status === "cancelled") return t("state.cancelled")
  if (r.status === "active") return t("state.active")
  if (r.status === "requested" || r.status === "unconfirmed") return t("state.requested")
  if (r.status === "offered") return t("state.offered")
  if (r.status === "waiting") return r.waitingPosition ? t("state.waitingAt", { position: String(r.waitingPosition) }) : t("state.waiting")
  return t("state.gone")
}

/** The card's one-line summary: « 9 places confirmées · 2 en liste d'attente ». */
export function seriesSummaryText(kinds: ("place" | "waiting" | "request" | "refused")[], t: SeriesTexts): string {
  return listed((["place", "request", "waiting", "refused"] as const).map((k) => {
    const count = kinds.filter((kind) => kind === k).length
    return count > 0 && t(`summary.${k}`, { count })
  }), " · ")
}

/** What the dates already open hold for this person; the ones opening later are said apart. */
export function seriesPreviewSentence(c: PreviewCounts, t: SeriesTexts): string {
  const parts = listed((["free", "waiting", "full", "mine"] as const).map((k) => c[k] > 0 && t(`offer.${k}`, { count: c[k] })), ", ")
  return listed([
    c.total === 0 ? t("offer.previewNone") : t("offer.preview", { count: c.total, parts }),
    !!c.laterFrom && t("offer.notOpen", { day: seriesDay(`${c.laterFrom}T12:00:00Z`) }),
  ], " ")
}

/** Every text of the volunteer's sign-up panel. */
export function seriesPanelTexts(offer: Pick<SeriesOffer, "pattern" | "firstDay"> & Slot, arrival: boolean, t: SeriesTexts, rhythmOf: Rhythm, tReplies: ReplyTexts): SeriesPanelTexts {
  const rhythm = rhythmOf(offer.pattern)
  return {
    title: t("action", { rhythm }),
    intro: arrival ? t("arrival.intro", { day: seriesDay(offer.firstDay) }) : undefined,
    commit: (until) => t("offer.commit", { rhythm, start: offer.startTime, end: offer.endTime, role: offer.roleName, day: seriesUntil(until) }),
    calculating: t("offer.calculating"),
    preview: (c) => seriesPreviewSentence(c, t),
    previewFailed: t("offer.previewFailed"),
    later: t("offer.later"),
    toTheEnd: (day) => t("offer.toTheEnd", { day }),
    chooseEnd: t("offer.chooseEnd"),
    lastDate: t("offer.lastDate"),
    range: (from, to) => t("offer.range", { from, to }),
    outOfRange: (from, to) => t("offer.outOfRange", { from, to }),
    backToEnd: t("offer.backToEnd"),
    confirm: t("offer.confirm", { rhythm }),
    notNow: t("offer.notNow"),
    sending: t("sending"),
    saveFailed: t("offer.failed"),
    refused: (body) => replyText(body, tReplies)?.text,
    offline: t("offline"),
  }
}

/** Said once the series is recorded: « C'est noté : 9 dates ajoutées, 2 en liste d'attente. » */
export function seriesCreatedText(p: { registered: number; waiting: number; requested: number; refused: number }, t: SeriesTexts): string {
  return t("created.text", { parts: listed((["registered", "requested", "waiting", "refused"] as const).map((k) => (k === "registered" || p[k] > 0) && t(`created.${k}`, { count: p[k] })), ", ") })
}

/** In the page's status region when the email's link opens no panel, or opens it without focus. */
export function seriesArrivalText(a: SeriesArrival, focused: boolean, t: SeriesTexts): string | null {
  if (a.kind === "in_place") return t("arrival.inPlace")
  if (a.kind === "gone") return t("arrival.gone")
  return focused ? null : t("arrival.open")
}

/** The stop confirmation: what will be cancelled, and the dates that stay (too late online, #946). */
export function seriesStopSentence(i: { cancellable: number; waitlisted: number; kept: string[]; team: string }, t: SeriesTexts): string {
  return listed([
    i.cancellable === 0 ? t("stopping.none") : t("stopping.cancelled", { count: i.cancellable }),
    i.cancellable > 0 && i.waitlisted > 0 && t("stopping.waitlist", { count: i.waitlisted }),
    i.kept.length > 0 && t("stopping.kept", { count: i.kept.length, days: i.kept.join(", "), team: i.team }),
  ], " ")
}

/** Said once the series is stopped: « Série arrêtée : 8 dates annulées. » */
export function seriesStoppedText(r: { cancelled: number; kept: string[] }, t: SeriesTexts): string {
  return listed([
    r.cancelled > 0 ? t("stopped.cancelled", { count: r.cancelled }) : t("stopped.text"),
    r.kept.length > 0 && t("stopped.kept", { count: r.kept.length }),
  ], " ")
}

/** Which reminder sentence applies: reminders switched off come first, then an event without « la veille ». */
const reminderKey = (mode: PageSeries["reminder"], off: boolean, eveUnavailable: boolean) =>
  off ? "off" as const : mode === "eve" && eveUnavailable ? "eveUnavailable" as const : mode

export const seriesReminderHelpText = (mode: PageSeries["reminder"], s: Pick<PageSeries, "remindersOff" | "eveUnavailable">, t: SeriesTexts): string =>
  t(`reminderHelp.${reminderKey(mode, s.remindersOff, s.eveUnavailable)}`)

/** Said once the choice is saved, with the slot: several series can share the page. */
export const seriesReminderDoneText = (mode: PageSeries["reminder"], s: Slot & Pick<PageSeries, "remindersOff" | "eveUnavailable">, t: SeriesTexts): string =>
  t(`reminderDone.${reminderKey(mode, s.remindersOff, s.eveUnavailable)}`, { slot: seriesSlotText(s, t) })
