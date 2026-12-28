"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTeamName } from "@/components/public/TeamNameContext"
import { useEffect, useLayoutEffect, useState } from "react"
import AbsenceLineItem from "@/components/AbsenceLineItem"
import DocMoreLink from "@/components/DocMoreLink"
import { focusFirstAvailable, type FocusCandidate } from "@/lib/focus-return"
import {
  ABSENCE_RANGE_ERRORS, absenceLastDay, absencesOverlap, checkAbsenceRange,
  type AbsenceRange, type AbsenceView,
} from "@/lib/volunteer-absence"
import { ABSENCE_DOC_LINK, absenceEffects, absenceIntro, absenceSavingStatus, absenceLengthSummary, absenceLineText, type AbsenceLine, absenceConfirmWarning, absencePreviewRange,
  ABSENCE_BACK_BUTTON, ABSENCE_CLOSE_BUTTON, ABSENCE_CONFIRM_BUTTON, ABSENCE_HINT, 
  absenceKeepContact, ABSENCE_KEEP_TITLE, ABSENCE_OPEN_ANOTHER_BUTTON, ABSENCE_OPEN_BUTTON, ABSENCE_PREVIEW_BUTTON,
  ABSENCE_PREVIEW_EMPTY, ABSENCE_SECTION_TITLE, absenceEndButton, absenceEndDetail,
  absenceEndedMessage, absenceEndQuestion, absencePreview, absencePreviewTitle, absenceRangeLabel,
  absenceSavedMessage, absenceStarted,
} from "@/lib/volunteer-absence-copy"

type Registration = { id: string; shift: { date: string }; selfCancel: { allowed: boolean } }

type Props<R extends Registration> = {
  token: string
  today: string
  initialAbsences: AbsenceView[]
  registrations: readonly R[]
  /** A registration in the preview: date, then time, event, poste, and the state when not a place. */
  line: (reg: R) => AbsenceLine
  /** Whether the person has regular sign-ups (a series): only then are they mentioned. */
  hasSeries?: boolean
  renewed: boolean
  contactEmail: string | null
  /** The registrations the server cancelled: removed from the page's list. */
  onCancelled: (ids: string[]) => void
}

type Step =
  | { kind: "closed" }
  | { kind: "form"; absenceId: string | null }
  | { kind: "preview"; absenceId: string | null; range: AbsenceRange }

type FieldErrors = { from?: string; until?: string; form?: string }

const SECTION_TITLE_ID = "org-absence-title"
const OPEN_ID = "org-absence-open"
const FROM_ID = "org-absence-from"
const UNTIL_ID = "org-absence-until"
const HINT_ID = "org-absence-hint"
const STARTED_ID = "org-absence-started"
const PREVIEW_TITLE_ID = "org-absence-preview-title"
const RESULT_ID = "org-absence-result"
const REGION_ID = "org-absence"
const changeId = (id: string) => `org-absence-change-${id}`
const endId = (id: string) => `org-absence-end-${id}`
const keepId = (id: string) => `org-absence-keep-${id}`
const byId = (id: string) => () => document.getElementById(id)

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const secondaryButton = `inline-flex items-center justify-center min-h-11 text-sm font-medium text-blue-700 border border-blue-600 rounded-lg px-3 py-1.5 hover:bg-blue-50 aria-disabled:opacity-50 ${focusRing}`
const primaryButton = `inline-flex items-center justify-center min-h-11 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-lg px-4 py-1.5 hover:bg-blue-700 aria-disabled:opacity-50 ${focusRing}`
const quietButton = `inline-flex items-center justify-center min-h-11 text-sm font-medium text-gray-800 border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-50 aria-disabled:opacity-50 ${focusRing}`
// 16px in the fields: iOS zooms into any smaller field on focus.
// A field in error keeps its red border while focused (the focus rule would make it blue).
const field = "input mt-1 min-h-11 !text-base aria-[invalid=true]:!border-red-700"

/**
 * « Tes absences » on the organisation-wide personal page (#1923): declare dates away, see exactly
 * what goes before confirming, change or end an absence. Inline, never a modal; the dates are
 * native date fields checked with the server's own rules (src/lib/volunteer-absence.ts), and the
 * result says what the server really did. Each outcome is said once, by moving the focus to it:
 * the result, or the field that has an error; never a live region on top, which would say it twice.
 */
export default function AbsenceSection<R extends Registration>({
  token, today, initialAbsences, registrations, line, hasSeries = false, renewed, contactEmail, onCancelled,
}: Props<R>) {
  const team = useTeamName()
  const [absences, setAbsences] = useState(initialAbsences)
  const [step, setStep] = useState<Step>({ kind: "closed" })
  const [from, setFrom] = useState("")
  const [until, setUntil] = useState("")
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ text: string; kept: string[]; error?: boolean } | null>(null)
  const [ending, setEnding] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<FocusCandidate[] | null>(null)
  const [summary, setSummary] = useState<{ text: string; warning: string | null } | null>(null)

  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    const inRegion = !active || active === document.body || !!document.getElementById(REGION_ID)?.contains(active)
    if (inRegion) focusFirstAvailable(focusRequest)
  }, [focusRequest])

  const editing = step.kind !== "closed" && step.absenceId ? absences.find((a) => a.id === step.absenceId) ?? null : null
  const startedEdit = !!editing && absenceStarted(editing, today)
  const fromValue = startedEdit && editing ? editing.fromDay : from
  // Settles before it is said: a native date field changes with every digit typed.
  useEffect(() => {
    const id = setTimeout(() => setSummary(step.kind === "form" ? absenceLengthSummary({ fromDay: fromValue, untilDay: until }, today, "tu") : null), 700)
    return () => clearTimeout(id)
  }, [fromValue, until, today, step.kind])
  const disabled = renewed

  function open(absence: AbsenceView | null) {
    if (disabled || busy) return
    setErrors({})
    setResult(null)
    setEnding(null)
    setFrom(absence?.fromDay ?? "")
    setUntil(absence?.untilDay ?? "")
    setStep({ kind: "form", absenceId: absence?.id ?? null })
    const started = !!absence && absenceStarted(absence, today)
    setFocusRequest([byId(started ? UNTIL_ID : FROM_ID)])
  }

  function close() {
    const absenceId = step.kind !== "closed" ? step.absenceId : null
    setStep({ kind: "closed" })
    setErrors({})
    setFocusRequest([byId(absenceId ? changeId(absenceId) : OPEN_ID), byId(OPEN_ID), byId(SECTION_TITLE_ID)])
  }

  /** The same rules as the server, said under the field concerned. */
  function check(): AbsenceRange | null {
    const fieldErrors: FieldErrors = {}
    const checked = checkAbsenceRange({ fromDay: startedEdit ? today : fromValue || undefined, untilDay: until || undefined }, today)
    if (typeof checked === "string") {
      if (checked === "invalid") {
        if (!fromValue) fieldErrors.from = "Indique la date de début."
        if (!until) fieldErrors.until = "Indique la date de fin."
        if (fromValue && until) fieldErrors.from = ABSENCE_RANGE_ERRORS.invalid
      } else if (checked === "past") fieldErrors.from = ABSENCE_RANGE_ERRORS.past
      else fieldErrors.until = ABSENCE_RANGE_ERRORS[checked]
    } else {
      const range = startedEdit && editing ? { fromDay: editing.fromDay, untilDay: checked.untilDay } : checked
      const overlap = absences.some((a) => a.id !== editing?.id && absencesOverlap(range, a))
      if (overlap) fieldErrors.from = ABSENCE_RANGE_ERRORS.overlap
      else {
        setErrors({})
        return range
      }
    }
    setErrors(fieldErrors)
    setFocusRequest([byId(fieldErrors.from && !startedEdit ? FROM_ID : UNTIL_ID)])
    return null
  }

  function preview(e: React.FormEvent) {
    e.preventDefault()
    if (step.kind !== "form" || busy) return
    const range = check()
    if (!range) return
    setStep({ kind: "preview", absenceId: step.absenceId, range })
    setFocusRequest([byId(PREVIEW_TITLE_ID)])
  }

  function back() {
    if (step.kind !== "preview" || busy) return
    setStep({ kind: "form", absenceId: step.absenceId })
    setFocusRequest([byId(startedEdit ? UNTIL_ID : FROM_ID)])
  }

  async function confirm() {
    if (step.kind !== "preview" || busy || disabled) return
    setBusy(true)
    setErrors({})
    let answer: { absence?: AbsenceView; cancelledIds?: string[]; kept?: { registrationId: string }[]; error?: string } | null = null
    let failed: string | null = null
    try {
      const res = await fetch(`/api/public/mes-inscriptions/${encodeURIComponent(token)}/absences`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromDay: step.range.fromDay, untilDay: step.range.untilDay, ...(step.absenceId ? { absenceId: step.absenceId } : {}) }),
      })
      answer = await res.json().catch(() => null)
      if (!res.ok || !answer?.absence) failed = typeof answer?.error === "string" ? answer.error : "L'absence n'a pas pu être enregistrée. Réessaie plus tard."
    } catch {
      failed = "Connexion impossible. Vérifie ton réseau et réessaie."
    }
    setBusy(false)
    if (failed || !answer?.absence) {
      // Back to the dates, the reason under them: the person corrects or tries again.
      setStep({ kind: "form", absenceId: step.absenceId })
      setErrors({ form: failed ?? undefined })
      setFocusRequest([byId(startedEdit ? UNTIL_ID : FROM_ID)])
      return
    }
    const saved = answer.absence
    const cancelledIds = answer.cancelledIds ?? []
    const keptIds = new Set((answer.kept ?? []).map((k) => k.registrationId))
    const kept = registrations.filter((r) => keptIds.has(r.id)).map((r) => absenceLineText(line(r)))
    const text = absenceSavedMessage(saved, today, cancelledIds.length, keptIds.size, !!step.absenceId, team)
    setAbsences((rows) => [...rows.filter((a) => a.id !== saved.id), saved].sort((a, b) => a.fromDay.localeCompare(b.fromDay)))
    setStep({ kind: "closed" })
    setResult({ text, kept })
    onCancelled(cancelledIds)
    setFocusRequest([byId(RESULT_ID), byId(SECTION_TITLE_ID)])
  }

  function askEnd(absence: AbsenceView) {
    if (disabled || busy) return
    setResult(null)
    setEnding(absence.id)
    setFocusRequest([byId(keepId(absence.id))])
  }

  function keepAbsence(absence: AbsenceView) {
    if (busy) return
    setEnding(null)
    setFocusRequest([byId(endId(absence.id)), byId(SECTION_TITLE_ID)])
  }

  async function endIt(absence: AbsenceView) {
    if (busy || disabled) return
    const started = absenceStarted(absence, today)
    setBusy(true)
    let failed: string | null = null
    try {
      const res = await fetch(`/api/public/mes-inscriptions/${encodeURIComponent(token)}/absences`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ absenceId: absence.id }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        failed = typeof body?.error === "string" ? body.error : "L'absence n'a pas pu être modifiée. Réessaie plus tard."
      }
    } catch {
      failed = "Connexion impossible. Vérifie ton réseau et réessaie."
    }
    setBusy(false)
    setEnding(null)
    if (failed) {
      setResult({ text: failed, kept: [], error: true })
      setFocusRequest([byId(RESULT_ID), byId(endId(absence.id))])
      return
    }
    const text = absenceEndedMessage(started)
    setAbsences((rows) => rows.filter((a) => a.id !== absence.id))
    setResult({ text, kept: [] })
    setFocusRequest([byId(RESULT_ID), byId(OPEN_ID), byId(SECTION_TITLE_ID)])
  }

  const plan = step.kind === "preview" ? absencePreview(registrations, step.range) : null
  const describedBy = (error?: string, id?: string) => [HINT_ID, id === FROM_ID && startedEdit ? STARTED_ID : null, error ? `${id}-error` : null, errors.form ? "org-absence-form-error" : null].filter(Boolean).join(" ")

  return (
    <section id={REGION_ID} aria-labelledby={SECTION_TITLE_ID} className="bg-white rounded-xl border border-gray-200 p-4">
      <h2 id={SECTION_TITLE_ID} tabIndex={-1} className="text-lg font-bold text-gray-900 focus:outline-none">{ABSENCE_SECTION_TITLE}</h2>

      {result && (
        <div id={RESULT_ID} tabIndex={-1} className={`mt-3 rounded-lg border p-3 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-blue-600 forced-colors:border-[CanvasText] ${result.error ? "border-red-200 bg-red-50 text-red-900" : "border-green-200 bg-green-50 text-green-900"}`}>
          <p>{result.error ? `Erreur : ${result.text}` : result.text}</p>
          {result.kept.length > 0 && (
            <>
              <ul role="list" className="mt-2 list-disc pl-5 space-y-1">
                {result.kept.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
              {contactEmail && (
                <p className="mt-2">Email : <a href={`mailto:${contactEmail}`} className={`font-medium text-blue-700 underline underline-offset-2 rounded ${focusRing}`}>{contactEmail}</a></p>
              )}
            </>
          )}
        </div>
      )}

      {absences.length > 0 && (
        <ul role="list" className="mt-3 space-y-3">
          {absences.map((absence) => {
            const started = absenceStarted(absence, today)
            const label = absenceRangeLabel(absence, today)
            const asking = ending === absence.id
            return (
              <li key={absence.id} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-base font-semibold text-gray-900">{label}</p>
                {absence.createdByType === "admin" && <p className="text-xs text-gray-700 mt-0.5">Enregistrée par {team}.</p>}
                {!disabled && step.kind === "closed" && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button id={changeId(absence.id)} type="button" onClick={() => open(absence)} aria-disabled={busy || undefined} className={quietButton}>
                      Changer les dates<span className="sr-only"> : {label}</span>
                    </button>
                    <button
                      id={endId(absence.id)}
                      type="button"
                      onClick={() => askEnd(absence)}
                      aria-expanded={asking}
                      aria-controls={asking ? `org-absence-confirm-${absence.id}` : undefined}
                      aria-disabled={busy || undefined}
                      className={`inline-flex items-center justify-center min-h-11 text-sm text-red-700 border border-red-300 rounded-lg px-3 py-1.5 hover:bg-red-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700`}
                    >
                      {absenceEndButton(started)}<span className="sr-only"> : {label}</span>
                    </button>
                  </div>
                )}
                {asking && (
                  <div
                    id={`org-absence-confirm-${absence.id}`}
                    role="group"
                    aria-labelledby={`org-absence-confirm-title-${absence.id}`}
                    aria-describedby={`org-absence-confirm-desc-${absence.id}`}
                    onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); keepAbsence(absence) } }}
                    className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 space-y-2"
                  >
                    <p id={`org-absence-confirm-title-${absence.id}`} className="text-sm font-medium text-red-800">{absenceEndQuestion(started)}</p>
                    <p id={`org-absence-confirm-desc-${absence.id}`} className="text-sm text-red-800">{absenceEndDetail(started, hasSeries)}</p>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => endIt(absence)}
                        aria-disabled={busy || undefined}
                        aria-busy={busy || undefined}
                        className="flex-1 inline-flex items-center justify-center min-h-11 bg-red-700 text-white rounded-lg py-1.5 text-sm font-medium hover:bg-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                      >
                        {busy ? "Envoi en cours…" : absenceEndButton(started)}
                      </button>
                      <button id={keepId(absence.id)} type="button" onClick={() => keepAbsence(absence)} aria-disabled={busy || undefined} className={`flex-1 ${quietButton}`}>
                        Non, garder
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {step.kind === "closed" && (
        <>
          {absences.length === 0 && <p className="text-sm text-gray-700 mt-2 max-w-prose">{absenceIntro(hasSeries)}</p>}
          <p className="text-sm mt-1"><DocMoreLink href={ABSENCE_DOC_LINK} about="les absences" /></p>
          {!disabled && (
            <button id={OPEN_ID} type="button" onClick={() => open(null)} aria-disabled={busy || undefined} className={`mt-3 ${secondaryButton}`}>
              {absences.length === 0 ? ABSENCE_OPEN_BUTTON : ABSENCE_OPEN_ANOTHER_BUTTON}
            </button>
          )}
        </>
      )}

      {step.kind === "form" && (
        <form noValidate onSubmit={preview} className="mt-3 space-y-3">
          <p id={HINT_ID} className="text-sm text-gray-700">{ABSENCE_HINT}</p>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">Dates de l&apos;absence</legend>
            <div>
              <label htmlFor={FROM_ID} className="block text-sm font-medium text-gray-900">Du</label>
              <input
                id={FROM_ID}
                type="date"
                required
                autoComplete="off"
                value={fromValue}
                min={today}
                readOnly={startedEdit}
                aria-readonly={startedEdit || undefined}
                onChange={(e) => setFrom(e.target.value)}
                aria-invalid={errors.from ? true : undefined}
                aria-describedby={describedBy(errors.from, FROM_ID)}
                className={`${field} ${startedEdit ? "bg-gray-100" : ""}`}
              />
              {startedEdit && <p id={STARTED_ID} className="text-xs text-gray-700 mt-1">L&apos;absence a commencé : seule la fin peut changer.</p>}
              {errors.from && <p id={`${FROM_ID}-error`} className="text-sm text-red-800 mt-1">Erreur : {errors.from}</p>}
            </div>
            <div>
              <label htmlFor={UNTIL_ID} className="block text-sm font-medium text-gray-900">Au</label>
              <input
                id={UNTIL_ID}
                type="date"
                required
                autoComplete="off"
                value={until}
                min={fromValue && fromValue > today ? fromValue : today}
                max={fromValue ? absenceLastDay(fromValue) : undefined}
                onChange={(e) => setUntil(e.target.value)}
                aria-invalid={errors.until ? true : undefined}
                aria-describedby={describedBy(errors.until, UNTIL_ID)}
                className={field}
              />
              {errors.until && <p id={`${UNTIL_ID}-error`} className="text-sm text-red-800 mt-1">Erreur : {errors.until}</p>}
            </div>
          </fieldset>
          {/* The length and the range in words, said once the dates settle (critique F6). */}
          <p role="status" className="text-sm text-gray-800 empty:hidden">
            {summary && <>{summary.text}{summary.warning && <> <span className="block font-semibold text-gray-900">{summary.warning}</span></>}</>}
          </p>
          {/* No live region: the focus goes to « Du », whose description reads this (said once). */}
          <p id="org-absence-form-error" className="text-sm text-red-800 empty:hidden">{errors.form ? `Erreur : ${errors.form}` : ""}</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton}>{ABSENCE_PREVIEW_BUTTON}</button>
            <button type="button" onClick={close} className={quietButton}>{ABSENCE_CLOSE_BUTTON}</button>
          </div>
        </form>
      )}

      {step.kind === "preview" && plan && (
        <div className="mt-3 space-y-3">
          <p id={`${PREVIEW_TITLE_ID}-range`} className="text-sm font-semibold text-gray-900">{absencePreviewRange(step.range, today, step.absenceId !== null)}</p>
          <p id={`${PREVIEW_TITLE_ID}-effects`} className="text-sm text-gray-800">{absenceEffects(hasSeries)}</p>
          <h3 id={PREVIEW_TITLE_ID} tabIndex={-1} aria-describedby={`${PREVIEW_TITLE_ID}-range ${PREVIEW_TITLE_ID}-effects`} className="text-base font-semibold text-gray-900 focus:outline-none">{absencePreviewTitle(plan.cancel.length)}</h3>
          {plan.cancel.length > 0 ? (
            <ul role="list" aria-labelledby={PREVIEW_TITLE_ID} className="list-disc pl-5 space-y-2 text-sm">
              {plan.cancel.map((reg) => <AbsenceLineItem key={reg.id} line={line(reg)} />)}
            </ul>
          ) : (
            <p className="text-sm text-gray-700">{ABSENCE_PREVIEW_EMPTY}</p>
          )}
          {plan.keep.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-gray-900">{ABSENCE_KEEP_TITLE}</h4>
              <ul role="list" className="mt-1 list-disc pl-5 space-y-2 text-sm">
                {plan.keep.map((reg) => <AbsenceLineItem key={reg.id} line={line(reg)} />)}
              </ul>
              <p className="text-sm text-gray-700 mt-1">{absenceKeepContact(team)}</p>
            </div>
          )}
          {absenceConfirmWarning(plan.cancel.length, team) && <p id={`${PREVIEW_TITLE_ID}-warning`} className="text-sm text-gray-800">{absenceConfirmWarning(plan.cancel.length, team)}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={confirm} aria-describedby={plan.cancel.length > 0 ? `${PREVIEW_TITLE_ID}-warning` : undefined} aria-disabled={busy || undefined} aria-busy={busy || undefined} className={primaryButton}>
              {busy ? "Enregistrement…" : ABSENCE_CONFIRM_BUTTON}
            </button>
            <button type="button" onClick={back} aria-disabled={busy || undefined} className={quietButton}>{ABSENCE_BACK_BUTTON}</button>
          </div>
          <p role="status" className="text-sm text-gray-700 empty:hidden">{busy ? absenceSavingStatus(plan.cancel.length) : ""}</p>
        </div>
      )}
    </section>
  )
}
