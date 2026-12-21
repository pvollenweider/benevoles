"use client"

import { useState, type ReactNode } from "react"
import Switch from "@/components/public/Switch"
import { announce } from "@/lib/announce"
import { fmtRange } from "@/lib/gantt-utils"
import { requireTokenPath } from "@/lib/token-path"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { CANCEL_CONTACTS_INTRO, type CancelContact } from "@/lib/cancel-deadline"
import {
  SERIES_REMINDER_FAILURE, SERIES_REMINDER_SWITCH_LABEL, seriesReminderDone, seriesReminderHelp, seriesReminderState,
  seriesDateState, seriesDay, seriesSlotHint, seriesStopLabel, seriesStopText, seriesSummary, seriesTitle, seriesUntil,
  type PageSeries, type PageSeriesDate,
} from "@/lib/registration-series-copy"

/**
 * One series of dates on « Mes inscriptions » (#1921): its rhythm, slot and end, a one-line
 * summary, the dates to come in a list that unfolds (each date cancelled the usual way, its controls
 * given by the page), the past ones apart, and the stop: no new date, the dates ahead cancelled
 * after a confirmation that says exactly what happens. No card inside the card: rows with borders.
 */

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

export const seriesTitleId = (seriesId: string) => `series-title-${seriesId}`
export const seriesStopTriggerId = (seriesId: string) => `series-stop-${seriesId}`

type Controls = { closed: boolean; trigger: ReactNode; panels: ReactNode }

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
const liveMine = (d: PageSeriesDate) => !!d.registration?.volunteerIsMine && LIVE.has(d.registration.status)

export default function MySeriesCard({ token, series, open, onToggle, rowId, controlsFor, contactsFor, seriesOf, stopOpen, onStopOpen, onStopKeep, onStopped }: {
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
  stopOpen: boolean
  onStopOpen: () => void
  onStopKeep: () => void
  onStopped: (result: StopResult) => void
}) {
  const [stopping, setStopping] = useState(false)
  const [stopError, setStopError] = useState("")
  // Reminders before the dates (#1933): saved first, then shown; the old state stays on a failure.
  const [reminder, setReminder] = useState(series.reminder)
  const [reminderBusy, setReminderBusy] = useState(false)
  const [reminderStatus, setReminderStatus] = useState("")
  const [reminderError, setReminderError] = useState("")
  const titleId = seriesTitleId(series.id)
  const ahead = series.dates.filter((d) => !d.past)
  const past = series.dates.filter((d) => d.past)
  const next = ahead.find((d) => liveMine(d))
  const summary = seriesSummary(ahead.map(kindOf).filter((k): k is Kind => !!k).map((kind) => ({ kind })))

  // What the stop does, from the dates as the page knows them; the server decides again.
  // Only the dates the stop really cancels: registrations of this series (a date already held before
  // the series keeps its own registration and stays).
  const ofThis = (d: PageSeriesDate) => liveMine(d) && seriesOf(d.registration!.id) === series.id
  const cancellable = ahead.filter((d) => ofThis(d) && d.registration!.selfCancel.allowed)
  const waitlisted = cancellable.filter((d) => d.registration!.status !== "active" && d.registration!.status !== "requested").length
  const keptDates = ahead.filter((d) => ofThis(d) && !d.registration!.selfCancel.allowed)
  const stopText = seriesStopText({ cancellable: cancellable.length, waitlisted, kept: keptDates.map((d) => seriesDay(d.day)) })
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
      setStopError(typeof body?.error === "string" ? body.error : "La série n'a pas pu être arrêtée. Réessaie.")
    } catch {
      setStopError("Connexion impossible. Vérifie ta connexion et réessaie.")
    } finally {
      setStopping(false)
    }
  }

  async function changeReminder() {
    if (reminderBusy) return
    const next = reminder === "eve" ? "none" : "eve"
    setReminderBusy(true)
    setReminderStatus("")
    setReminderError("")
    let error: string | null = null
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, `/series/${encodeURIComponent(series.id)}/reminder`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: next }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) error = typeof body?.error === "string" && res.status !== 500 ? body.error : SERIES_REMINDER_FAILURE
    } catch {
      error = SERIES_REMINDER_FAILURE
    }
    setReminderBusy(false)
    if (error) {
      announce(setReminderError, error)
      return
    }
    setReminder(next)
    announce(setReminderStatus, seriesReminderDone(next, series))
  }

  const reminderHintId = `series-reminder-hint-${series.id}`
  const reminderErrorId = `series-reminder-error-${series.id}`

  const dateRow = (d: PageSeriesDate) => {
    const reg = d.registration
    const controls = reg && liveMine(d) && !d.past ? controlsFor(reg.id) : null
    return (
      <li key={d.day} id={reg ? rowId(reg.id) : undefined} className="py-2 first:pt-0 last:pb-0">
        <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <p className="text-sm text-gray-900 min-w-0">
            <span>{seriesDay(d.day)}</span>
            <span className="block text-xs text-gray-700">{seriesDateState(d)}</span>
          </p>
          {controls?.trigger}
        </div>
        {controls?.panels}
      </li>
    )
  }

  return (
    <article id={`series-card-${series.id}`} aria-labelledby={titleId} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div>
        <h3 id={titleId} tabIndex={-1} className="font-medium text-gray-900 text-sm focus:outline-none">{seriesTitle(series.pattern, series.roleName)}</h3>
        <p className="text-xs text-gray-700 mt-0.5">{fmtRange(series.startTime, series.endTime)} · jusqu&apos;au {seriesUntil(series.untilDay)}</p>
        {next && <p className="text-xs text-gray-700">Prochaine : {seriesDay(next.day)}</p>}
        {summary && <p className="text-xs text-gray-900 mt-1">{summary}</p>}
      </div>

      {ahead.length > 0 && (
        <details open={open.ahead} onToggle={(e) => onToggle("ahead", e.currentTarget.open)} className="group">
          <summary className={`cursor-pointer py-2 text-sm font-medium text-blue-700 hover:text-blue-900 rounded ${focusRing}`}>
            {ahead.length === 1 ? "La date à venir" : `Les ${ahead.length} dates à venir`}
          </summary>
          <ul className="mt-1 divide-y divide-gray-200 border-t border-gray-200 pt-2">{ahead.map(dateRow)}</ul>
        </details>
      )}
      {past.length > 0 && (
        <details open={open.past} onToggle={(e) => onToggle("past", e.currentTarget.open)}>
          <summary className={`cursor-pointer py-2 text-sm font-medium text-blue-700 hover:text-blue-900 rounded ${focusRing}`}>
            Dates passées ({past.length})
          </summary>
          <ul className="mt-1 divide-y divide-gray-200 border-t border-gray-200 pt-2">{past.map(dateRow)}</ul>
        </details>
      )}

      <div className="border-t border-gray-200 pt-3 space-y-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Switch
            checked={reminder === "eve"}
            onToggle={changeReminder}
            describedBy={reminderError ? `${reminderHintId} ${reminderErrorId}` : reminderHintId}
            busy={reminderBusy}
            data-series-reminder-switch
          >
            {SERIES_REMINDER_SWITCH_LABEL}<span className="sr-only">{seriesSlotHint(series)}</span>
          </Switch>
          {/* The state in words for sight; aria-checked already says it to a screen reader. */}
          <p aria-hidden="true" className={`text-sm font-medium ${reminder === "eve" ? "text-blue-700" : "text-gray-700"}`}>{seriesReminderState(reminder)}</p>
          {/* Visible only: the result is said once by the status line below. */}
          {reminderBusy && <span className="text-sm text-gray-700">Enregistrement…</span>}
        </div>
        <p id={reminderHintId} className="text-xs text-gray-600">{seriesReminderHelp(reminder)}</p>
        {/* Always mounted, so that the next text is voiced (announce). */}
        <p id={reminderErrorId} role="alert" className={reminderError ? "text-xs text-red-700" : "sr-only"}>{reminderError}</p>
        <p role="status" className="sr-only">{reminderStatus}</p>
      </div>

      <div className="border-t border-gray-200 pt-3">
        <button
          id={seriesStopTriggerId(series.id)}
          type="button"
          onClick={stopOpen ? onStopKeep : onStopOpen}
          aria-expanded={stopOpen}
          aria-controls={stopOpen ? `series-stop-panel-${series.id}` : undefined}
          className="w-full sm:w-auto text-xs text-red-700 border border-red-300 rounded-lg px-3 py-1.5 text-left transition-colors hover:text-red-800 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
        >
          {seriesStopLabel(series.pattern)}<span className="sr-only">{seriesSlotHint(series)}</span>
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
            <p id={`series-stop-title-${series.id}`} className="text-sm font-medium text-red-800">{seriesStopLabel(series.pattern)} ?</p>
            <p id={`series-stop-desc-${series.id}`} className="text-xs text-red-800">{stopText}</p>
            {keptContacts.length > 0 && (
              <div className="text-xs text-red-800">
                <p>{CANCEL_CONTACTS_INTRO}</p>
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
                {cancellable.length > 0 ? "Arrêter et annuler mes prochaines dates" : "Arrêter la série"}
              </button>
              <button
                id={`series-stop-keep-${series.id}`}
                type="button"
                onClick={() => { if (!stopping) onStopKeep() }}
                aria-disabled={stopping || undefined}
                className="sm:flex-1 border border-gray-200 bg-white text-gray-700 rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-gray-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                Garder la série
              </button>
            </div>
            {stopping && <p className="text-xs text-red-800">Envoi en cours…</p>}
            <p role="alert" className={stopError ? "text-xs text-red-800" : "sr-only"}>{stopError}</p>
          </div>
        )}
      </div>
    </article>
  )
}
