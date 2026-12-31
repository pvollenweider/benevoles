"use client"

import { useTranslations } from "next-intl"
import { replyText } from "@/i18n/reply"
import { useTeamName } from "@/components/public/TeamNameContext"
import { useEffect, useRef, useState, type ReactNode } from "react"
import SeriesHandoverBlock from "./SeriesHandoverBlock"
import SeriesStop, { type StopResult } from "./SeriesStop"
import { announce } from "@/lib/announce"
import { fmtRange } from "@/lib/gantt-utils"
import { useRhythm } from "@/components/public/useRhythm"
import { requireTokenPath } from "@/lib/token-path"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import type { CancelContact } from "@/lib/cancel-deadline"
import { seriesDay, seriesUntil, type PageSeries, type PageSeriesDate } from "@/lib/registration-series-copy"
import {
  seriesDateStateText, seriesHoursText, seriesReminderDoneText, seriesReminderHelpText, seriesSlotText, seriesStopSentence, seriesSummaryText, seriesTitleText,
} from "@/lib/series-texts"

/**
 * One series of dates on « Mes inscriptions » (#1921): its rhythm, slot and end, a one-line
 * summary, the dates to come in a list that unfolds (each date cancelled the usual way, its controls
 * given by the page), the past ones apart, and the stop: no new date, the dates ahead cancelled
 * after a confirmation that says exactly what happens. No card inside the card: rows with borders.
 */

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

export const seriesTitleId = (seriesId: string) => `series-title-${seriesId}`

/** `until`: the deadline to cancel by oneself, which describes the trigger. */
type Controls = { trigger: ReactNode; until: ReactNode; panels: ReactNode }

type Kind = "place" | "waiting" | "request" | "refused"
function kindOf(d: PageSeriesDate): Kind | null {
  if (d.outcome === "refused") return "refused"
  const r = d.registration
  if (!r || !r.volunteerIsMine) return null
  if (r.status === "active") return "place"
  if (r.status === "waiting" || r.status === "offered") return "waiting"
  if (r.status === "requested" || r.status === "unconfirmed") return "request"
  return null
}

const LIVE = new Set<string>(LIVE_STATUSES)
/** The pause after the last change of the reminder choice before it is saved. */
const REMINDER_SETTLE_MS = 500
const liveMine = (d: PageSeriesDate) => !!d.registration?.volunteerIsMine && LIVE.has(d.registration.status)

export default function MySeriesCard({ token, series, open, onToggle, rowId, controlsFor, contactsFor, seriesOf, isOutsideVolunteering = () => false, stopOnly = false, stopOpen, onStopOpen, onStopKeep, onStopClose = () => {}, onStopped }: {
  token: string
  series: PageSeries
  /** Whether the dates are unfolded: held by the page, so a refresh keeps it. */
  open: { ahead: boolean; past: boolean }
  onToggle: (part: "ahead" | "past", open: boolean) => void
  /** The id of a date's row: the page's card id of its registration, the focus region of a cancel. */
  rowId: (registrationId: string) => string
  /** The page's withdrawal controls of a date still held, null when the page has no such registration. */
  controlsFor: (registrationId: string) => Controls | null
  /** Whom to tell for a date it is too late to cancel online (#946). */
  contactsFor: (registrationId: string) => CancelContact[]
  /** The series a registration belongs to, as the server cancels it on a stop. */
  seriesOf: (registrationId: string) => string | null
  /** Whether a date is held outside volunteering (#1929), said under it. */
  isOutsideVolunteering?: (registrationId: string) => boolean
  /** No registration is left: the links are all cancelled, and they only stop the series (cancelled-link-series.ts). */
  stopOnly?: boolean
  stopOpen: boolean
  onStopOpen: () => void
  onStopKeep: () => void
  /** Closes the stop panel without moving the focus: the handover form opened (#1923, lot 5d). */
  onStopClose?: () => void
  onStopped: (result: StopResult) => void
}) {
  const t = useTranslations("series")
  const tReplies = useTranslations("replies")
  const rhythm = useRhythm()
  const team = useTeamName()
  // Reminders before the dates (#1933): the option shown is the one chosen; it is saved half a second
  // after the last change (arrow keys walk through the options), one request at a time, and the
  // last saved choice comes back on a failure.
  const [reminder, setReminder] = useState(series.reminder)
  const [reminderBusy, setReminderBusy] = useState(false)
  const savedReminder = useRef(series.reminder)
  const wantedReminder = useRef(series.reminder)
  const reminderTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reminderInFlight = useRef<PageSeries["reminder"] | null>(null)
  // Leaving the page (or the card going away) before the pause ends still saves the last choice:
  // a request that outlives the page, without any state to update.
  const reminderPath = requireTokenPath("/api/public/registrations", token, `/series/${encodeURIComponent(series.id)}/reminder`)
  // A ref: the page may go on through another link while a choice is in its pause.
  const reminderUrl = useRef(reminderPath)
  useEffect(() => { reminderUrl.current = reminderPath }, [reminderPath])
  useEffect(() => {
    const flush = () => {
      // Pending: a choice still in its pause, or one other than the request on its way (two requests
      // then race; the later one usually lands last, a gap accepted for a page being left).
      if (reminderTimer.current) clearTimeout(reminderTimer.current)
      reminderTimer.current = null
      const against = reminderInFlight.current ?? savedReminder.current
      if (wantedReminder.current === against) return
      void fetch(reminderUrl.current, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: wantedReminder.current }) }).catch(() => {})
    }
    window.addEventListener("pagehide", flush)
    return () => { window.removeEventListener("pagehide", flush); flush() }
  }, [])
  const [reminderStatus, setReminderStatus] = useState("")
  const [reminderError, setReminderError] = useState("")
  const titleId = seriesTitleId(series.id)
  const ahead = series.dates.filter((d) => !d.past)
  const past = series.dates.filter((d) => d.past)
  const next = ahead.find((d) => liveMine(d))
  const summary = seriesSummaryText(ahead.map(kindOf).filter((k): k is Kind => !!k), t)

  // What the stop does, from the dates as the page knows them; the server decides again.
  // Only the dates the stop really cancels: registrations of this series (a date already held before
  // the series keeps its own registration and stays).
  const ofThis = (d: PageSeriesDate) => liveMine(d) && seriesOf(d.registration!.id) === series.id
  const cancellable = ahead.filter((d) => ofThis(d) && d.registration!.selfCancel.allowed)
  const waitlisted = cancellable.filter((d) => d.registration!.status !== "active" && d.registration!.status !== "requested").length
  const keptDates = ahead.filter((d) => ofThis(d) && !d.registration!.selfCancel.allowed)
  const stopText = seriesStopSentence({ cancellable: cancellable.length, waitlisted, kept: keptDates.map((d) => seriesDay(d.day)), team }, t)
  const slot = seriesSlotText(series, t)
  const reminderOptions = [
    { value: "none", detail: null },
    { value: "eve", detail: series.eveUnavailable && !series.remindersOff ? t("reminder.eveUnavailable") : null },
    { value: "monthly", detail: t("reminder.monthlyDetail") },
  ] as const
  const keptContacts = keptDates.length > 0 ? contactsFor(keptDates[0].registration!.id) : []

  function chooseReminder(mode: PageSeries["reminder"]) {
    setReminder(mode)
    setReminderStatus("")
    setReminderError("")
    wantedReminder.current = mode
    if (reminderTimer.current) clearTimeout(reminderTimer.current)
    reminderTimer.current = setTimeout(() => void saveReminder(), REMINDER_SETTLE_MS)
  }

  async function saveReminder() {
    reminderTimer.current = null
    if (reminderInFlight.current !== null) return
    const mode = wantedReminder.current
    // Back on the choice already saved (after a change, or a failed one): nothing to send.
    if (mode === savedReminder.current) {
      setReminderBusy(false)
      return
    }
    reminderInFlight.current = mode
    setReminderBusy(true)
    let error: string | null = null
    try {
      const res = await fetch(reminderUrl.current, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) error = (res.status !== 500 ? replyText(body, tReplies)?.text : null) ?? t("reminder.failed")
    } catch {
      error = t("reminder.failed")
    }
    reminderInFlight.current = null
    // Changed again while this one was failing: the newer choice still goes out, and only its
    // result is said.
    if (error && wantedReminder.current !== mode) {
      if (!reminderTimer.current) void saveReminder()
      return
    }
    if (error) {
      wantedReminder.current = savedReminder.current
      setReminder(savedReminder.current)
      setReminderBusy(false)
      announce(setReminderError, error)
      return
    }
    savedReminder.current = mode
    // Changed again while this one was on its way: send the newer choice, say only the last.
    if (wantedReminder.current !== mode) {
      if (!reminderTimer.current) void saveReminder()
      return
    }
    setReminderBusy(false)
    announce(setReminderStatus, seriesReminderDoneText(mode, series, t))
  }

  const reminderHintId = `series-reminder-hint-${series.id}`
  const reminderErrorId = `series-reminder-error-${series.id}`

  const dateRow = (d: PageSeriesDate) => {
    const reg = d.registration
    const controls = reg && liveMine(d) && !d.past ? controlsFor(reg.id) : null
    return (
      <li key={d.day} id={reg ? rowId(reg.id) : undefined} className="py-2 first:pt-0 last:pb-0">
        <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="min-w-0">
            <p className="text-sm text-gray-900">
              <span>{seriesDay(d.day)}</span>
              <span className="block text-xs text-gray-700">{seriesDateStateText(d, t)}</span>
              {reg && liveMine(d) && isOutsideVolunteering(reg.id) && <span className="block text-xs text-gray-700">{t("outsideVolunteering")}</span>}
            </p>
            {controls?.until}
          </div>
          {controls?.trigger}
        </div>
        {controls?.panels}
      </li>
    )
  }

  return (
    <article id={`series-card-${series.id}`} aria-labelledby={titleId} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div>
        <h3 id={titleId} tabIndex={-1} className="font-medium text-gray-900 text-sm focus:outline-none">{seriesTitleText(series.pattern, series.roleName, t, rhythm)}<span className="sr-only">, {seriesHoursText(series, t)}</span></h3>
        <p className="text-xs text-gray-700 mt-0.5">{t("until", { hours: fmtRange(series.startTime, series.endTime), day: seriesUntil(series.untilDay) })}</p>
        {next && <p className="text-xs text-gray-700">{t("next", { day: seriesDay(next.day) })}</p>}
        {summary && <p className="text-xs text-gray-900 mt-1">{summary}</p>}
      </div>

      {ahead.length > 0 && (
        <details open={open.ahead} onToggle={(e) => onToggle("ahead", e.currentTarget.open)} className="group">
          <summary className={`cursor-pointer py-2 text-sm font-medium text-blue-700 hover:text-blue-900 rounded ${focusRing}`}>
            {t("ahead", { count: ahead.length })}
          </summary>
          <ul className="mt-1 divide-y divide-gray-200 border-t border-gray-200 pt-2">{ahead.map(dateRow)}</ul>
        </details>
      )}
      {past.length > 0 && (
        <details open={open.past} onToggle={(e) => onToggle("past", e.currentTarget.open)}>
          <summary className={`cursor-pointer py-2 text-sm font-medium text-blue-700 hover:text-blue-900 rounded ${focusRing}`}>
            {t("past", { count: past.length })}
          </summary>
          <ul className="mt-1 divide-y divide-gray-200 border-t border-gray-200 pt-2">{past.map(dateRow)}</ul>
        </details>
      )}

      {!stopOnly && <div className="border-t border-gray-200 pt-3 space-y-1">
        <fieldset
          aria-describedby={reminderError ? `${reminderHintId} ${reminderErrorId}` : reminderHintId}
          data-series-reminder-choice
        >
          <legend className="text-sm font-medium text-gray-900">
            {t("reminder.legend")}<span className="sr-only"> {slot}</span>
            {/* Visible only: the result is said once by the status line below. */}
            {reminderBusy && <span aria-hidden="true" className="ml-2 font-normal text-gray-700">{t("reminder.saving")}</span>}
          </legend>
          <div className="mt-1 flex flex-col">
            {reminderOptions.map((o) => (
              <label key={o.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm text-gray-800 hover:bg-gray-50">
                <input
                  type="radio"
                  name={`series-reminder-${series.id}`}
                  value={o.value}
                  checked={reminder === o.value}
                  onChange={() => chooseReminder(o.value)}
                  className="h-5 w-5 shrink-0 accent-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                />
                <span className="min-w-0 break-words">
                  {t(`reminder.${o.value}`)}
                  {o.detail && <span className="text-gray-700"> {o.detail}</span>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p id={reminderHintId} className="text-xs text-gray-600">{seriesReminderHelpText(reminder, series, t)}</p>
        {/* Always mounted, so that the next text is voiced (announce). */}
        <p id={reminderErrorId} role="alert" className={reminderError ? "text-xs text-red-700" : "sr-only"}>{reminderError}</p>
        <p role="status" className="sr-only">{reminderStatus}</p>
      </div>}

      {!stopOnly && <SeriesHandoverBlock token={token} series={series} slotHint={` ${slot}`} otherOpen={stopOpen} onOpen={onStopClose} />}

      <SeriesStop
        token={token} series={series} open={stopOpen} onOpen={onStopOpen} onKeep={onStopKeep} onStopped={onStopped}
        text={stopText} cancelsDates={cancellable.length > 0} contacts={keptContacts}
      />
    </article>
  )
}
