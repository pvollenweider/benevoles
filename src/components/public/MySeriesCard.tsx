"use client"

import { useTranslations } from "next-intl"
import { useTeamName } from "@/components/public/TeamNameContext"
import { useEffect, useRef, useState, type ReactNode } from "react"
import SeriesHandoverBlock from "./SeriesHandoverBlock"
import { announce } from "@/lib/announce"
import { fmtRange } from "@/lib/gantt-utils"
import { OUTSIDE_VOLUNTEERING_LABEL } from "@/lib/outside-volunteering"
import { requireTokenPath } from "@/lib/token-path"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import type { CancelContact } from "@/lib/cancel-deadline"
import { seriesDay, seriesUntil, type PageSeries, type PageSeriesDate } from "@/lib/registration-series-copy"
import {
  seriesDateStateText, seriesReminderDoneText, seriesReminderHelpText, seriesSlotText, seriesStopLabelText, seriesStopSentence, seriesSummaryText, seriesTitleText,
} from "@/lib/series-texts"

/**
 * One series of dates on « Mes inscriptions » (#1921): its rhythm, slot and end, a one-line
 * summary, the dates to come in a list that unfolds (each date cancelled the usual way, its controls
 * given by the page), the past ones apart, and the stop: no new date, the dates ahead cancelled
 * after a confirmation that says exactly what happens. No card inside the card: rows with borders.
 */

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

export const seriesTitleId = (seriesId: string) => `series-title-${seriesId}`
export const seriesStopTriggerId = (seriesId: string) => `series-stop-${seriesId}`

/** `until`: the deadline to cancel by oneself, which describes the trigger. */
type Controls = { trigger: ReactNode; until: ReactNode; panels: ReactNode }

export type StopResult = { cancelled: number; kept: string[] }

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

export default function MySeriesCard({ token, series, open, onToggle, rowId, controlsFor, contactsFor, seriesOf, isOutsideVolunteering = () => false, stopOpen, onStopOpen, onStopKeep, onStopClose = () => {}, onStopped }: {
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
  stopOpen: boolean
  onStopOpen: () => void
  onStopKeep: () => void
  /** Closes the stop panel without moving the focus: the handover form opened (#1923, lot 5d). */
  onStopClose?: () => void
  onStopped: (result: StopResult) => void
}) {
  const t = useTranslations("series")
  const tWithdraw = useTranslations("withdrawal")
  const team = useTeamName()
  const [stopping, setStopping] = useState(false)
  const [stopError, setStopError] = useState("")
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
  const stopLabel = seriesStopLabelText(series.pattern, t)
  const reminderOptions = [
    { value: "none", detail: null },
    { value: "eve", detail: series.eveUnavailable && !series.remindersOff ? t("reminder.eveUnavailable") : null },
    { value: "monthly", detail: t("reminder.monthlyDetail") },
  ] as const
  const keptContacts = keptDates.length > 0 ? contactsFor(keptDates[0].registration!.id) : []

  async function stop() {
    if (stopping) return
    setStopping(true)
    setStopError("")
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, `/series/${encodeURIComponent(series.id)}/stop`), { method: "POST" })
      const body = await res.json().catch(() => null)
      if (res.ok) {
        onStopped({ cancelled: body?.cancelled ?? 0, kept: Array.isArray(body?.kept) ? body.kept : [] })
        return
      }
      setStopError(typeof body?.error === "string" ? body.error : t("stopping.failed"))
    } catch {
      setStopError(t("offline"))
    } finally {
      setStopping(false)
    }
  }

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
      if (!res.ok) error = typeof body?.error === "string" && res.status !== 500 ? body.error : t("reminder.failed")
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
              {reg && liveMine(d) && isOutsideVolunteering(reg.id) && <span className="block text-xs text-gray-700">{OUTSIDE_VOLUNTEERING_LABEL}</span>}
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
        <h3 id={titleId} tabIndex={-1} className="font-medium text-gray-900 text-sm focus:outline-none">{seriesTitleText(series.pattern, series.roleName, t)}</h3>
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

      <div className="border-t border-gray-200 pt-3 space-y-1">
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
      </div>

      <SeriesHandoverBlock token={token} series={series} slotHint={` ${slot}`} otherOpen={stopOpen} onOpen={onStopClose} />

      <div className="border-t border-gray-200 pt-3">
        <button
          id={seriesStopTriggerId(series.id)}
          type="button"
          onClick={stopOpen ? onStopKeep : () => { setStopError(""); onStopOpen() }}
          aria-expanded={stopOpen}
          aria-controls={stopOpen ? `series-stop-panel-${series.id}` : undefined}
          className="w-full sm:w-auto text-xs text-red-700 border border-red-300 rounded-lg px-3 py-1.5 text-left transition-colors hover:text-red-800 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
        >
          {stopLabel}<span className="sr-only"> {slot}</span>
        </button>
        {stopOpen && (
          <div
            id={`series-stop-panel-${series.id}`}
            role="alertdialog"
            aria-labelledby={`series-stop-title-${series.id}`}
            aria-describedby={`series-stop-desc-${series.id}`}
            onKeyDown={(e) => { if (e.key === "Escape" && !stopping) { e.preventDefault(); onStopKeep() } }}
            className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2"
          >
            <p id={`series-stop-title-${series.id}`} className="text-sm font-medium text-red-800">{t("stopping.title", { action: stopLabel })}</p>
            <p id={`series-stop-desc-${series.id}`} className="text-xs text-red-800">{stopText}</p>
            {keptContacts.length > 0 && (
              <div className="text-xs text-red-800">
                <p>{tWithdraw("contacts.intro")}</p>
                <ul className="mt-1 space-y-0.5">
                  {keptContacts.map((c) => (
                    <li key={c.label}>
                      {c.label} :{" "}
                      {c.href
                        ? <a href={c.href} className="inline-block py-1 font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{c.text}</a>
                        : <span className="font-medium">{c.text}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <button
                type="button"
                onClick={stop}
                aria-disabled={stopping || undefined}
                aria-busy={stopping || undefined}
                className="sm:flex-1 bg-red-700 text-white rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
              >
                {cancellable.length > 0 ? t("stopping.confirmDates") : t("stopping.confirm")}
              </button>
              <button
                id={`series-stop-keep-${series.id}`}
                type="button"
                onClick={() => { if (!stopping) onStopKeep() }}
                aria-disabled={stopping || undefined}
                className="sm:flex-1 border border-gray-200 bg-white text-gray-700 rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-gray-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                {t("stopping.keep")}
              </button>
            </div>
            {stopping && <p className="text-xs text-red-800">{t("sending")}</p>}
            <p role="alert" className={stopError ? "text-xs text-red-800" : "sr-only"}>{stopError}</p>
          </div>
        )}
      </div>
    </article>
  )
}
