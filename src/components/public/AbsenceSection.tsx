"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTeamName } from "@/components/public/TeamNameContext"
import { useEffect, useLayoutEffect, useState, type ReactNode } from "react"
import { useTranslations } from "next-intl"
import { replyText } from "@/i18n/reply"
import AbsenceLineItem from "@/components/AbsenceLineItem"
import DocMoreLink from "@/components/DocMoreLink"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, type FocusCandidate } from "@/lib/focus-return"
import {
  absenceLastDay, absencesOverlap, checkAbsenceRange,
  type AbsenceRange, type AbsenceView,
} from "@/lib/volunteer-absence"
import { ABSENCE_DOC_LINK, absenceLineText, absencePreview, absenceStarted, type AbsenceLine } from "@/lib/volunteer-absence-copy"
import { absencePreviewText, absenceRangeText, absenceSavedText, absenceSummaryText } from "@/lib/absence-texts"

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
  /** Another request of the page is on its way (a withdrawal, the renewal of the link): none starts here. */
  locked?: boolean
  /** Tells the page that a request of this section is on its way, for the same reason. */
  onBusy?: (busy: boolean) => void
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

const hidden = (text: ReactNode) => <span className="sr-only">{text}</span>

/** Why POST refuses the dates (messages/fr/personal/absence.json, `refused`). */
const RANGE_REFUSALS = ["invalid", "past", "order", "too_long", "overlap"] as const

/**
 * « Tes absences » on the organisation-wide personal page (#1923): declare dates away, see exactly
 * what goes before confirming, change or end an absence. Inline, never a modal; the dates are
 * native date fields checked with the server's own rules (src/lib/volunteer-absence.ts), and the
 * result says what the server really did. Each outcome is said once, by moving the focus to it:
 * the result, or the field that has an error. The status region speaks only when the focus did not
 * move: it was already on that field, or the person had gone elsewhere on the page.
 */
export default function AbsenceSection<R extends Registration>({
  token, today, initialAbsences, registrations, line, hasSeries = false, renewed, locked = false, onBusy, contactEmail, onCancelled,
}: Props<R>) {
  const t = useTranslations("absence")
  const tReplies = useTranslations("replies")
  const team = useTeamName()
  const [absences, setAbsences] = useState(initialAbsences)
  const [step, setStep] = useState<Step>({ kind: "closed" })
  const [from, setFrom] = useState("")
  const [until, setUntil] = useState("")
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusyHere] = useState(false)
  const [status, setStatus] = useState("")
  const [result, setResult] = useState<{ text: string; kept: string[]; error?: boolean } | null>(null)
  const [ending, setEnding] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; text?: string } | null>(null)
  const [summary, setSummary] = useState<{ text: string; warning: string | null } | null>(null)

  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    const inRegion = !active || active === document.body || !!document.getElementById(REGION_ID)?.contains(active)
    if (inRegion) focusFirstAvailable(focusRequest.candidates)
    if (focusRequest.text && (!inRegion || document.activeElement === active)) announce(setStatus, focusRequest.text)
  }, [focusRequest])

  /** Moves the focus; `text` is what the element it lands on says, for when it does not move. */
  function focusOn(candidates: FocusCandidate[], text?: string) {
    // What was said before is over: read later under the title, it would be out of date.
    setStatus("")
    setFocusRequest({ candidates, text })
  }
  function setBusy(on: boolean) {
    setBusyHere(on)
    onBusy?.(on)
  }

  // The link was renewed: it no longer saves anything, what was open closes with its buttons. The
  // page moves the focus to the title if it was in the section.
  const [closedFor, setClosedFor] = useState(renewed)
  if (closedFor !== renewed) {
    setClosedFor(renewed)
    if (renewed) {
      setStep({ kind: "closed" })
      setEnding(null)
    }
  }

  const editing = step.kind !== "closed" && step.absenceId ? absences.find((a) => a.id === step.absenceId) ?? null : null
  const startedEdit = !!editing && absenceStarted(editing, today)
  const fromValue = startedEdit && editing ? editing.fromDay : from
  // Settles before it is said: a native date field changes with every digit typed.
  useEffect(() => {
    const id = setTimeout(() => setSummary(step.kind === "form" ? absenceSummaryText({ fromDay: fromValue, untilDay: until }, today, t) : null), 700)
    return () => clearTimeout(id)
  }, [fromValue, until, today, step.kind, t])
  const disabled = renewed
  const waiting = busy || locked

  function open(absence: AbsenceView | null) {
    if (disabled || waiting) return
    setErrors({})
    setSummary(null)
    setResult(null)
    setEnding(null)
    setFrom(absence?.fromDay ?? "")
    setUntil(absence?.untilDay ?? "")
    setStep({ kind: "form", absenceId: absence?.id ?? null })
    const started = !!absence && absenceStarted(absence, today)
    focusOn([byId(started ? UNTIL_ID : FROM_ID)])
  }

  function close() {
    const absenceId = step.kind !== "closed" ? step.absenceId : null
    setStep({ kind: "closed" })
    setErrors({})
    focusOn([byId(absenceId ? changeId(absenceId) : OPEN_ID), byId(OPEN_ID), byId(SECTION_TITLE_ID)])
  }

  /** The same rules as the server, said under the field concerned. */
  function check(): AbsenceRange | null {
    const fieldErrors: FieldErrors = {}
    const checked = checkAbsenceRange({ fromDay: startedEdit ? today : fromValue || undefined, untilDay: until || undefined }, today)
    if (typeof checked === "string") {
      if (checked === "invalid") {
        if (!fromValue) fieldErrors.from = t("refused.from")
        if (!until) fieldErrors.until = t("refused.until")
        if (fromValue && until) fieldErrors.from = t("refused.invalid")
      } else if (checked === "past") fieldErrors.from = t("refused.past")
      else fieldErrors.until = t(`refused.${checked}`)
    } else {
      const range = startedEdit && editing ? { fromDay: editing.fromDay, untilDay: checked.untilDay } : checked
      const overlap = absences.some((a) => a.id !== editing?.id && absencesOverlap(range, a))
      if (overlap) fieldErrors[startedEdit ? "until" : "from"] = t("refused.overlap")
      else {
        setErrors({})
        return range
      }
    }
    setErrors(fieldErrors)
    const message = startedEdit ? fieldErrors.until : fieldErrors.from ?? fieldErrors.until
    focusOn([byId(fieldErrors.from && !startedEdit ? FROM_ID : UNTIL_ID)], message && t("error", { message }))
    return null
  }

  function preview(e: React.FormEvent) {
    e.preventDefault()
    if (step.kind !== "form" || busy) return
    const range = check()
    if (!range) return
    setStep({ kind: "preview", absenceId: step.absenceId, range })
    focusOn([byId(PREVIEW_TITLE_ID)])
  }

  function back() {
    if (step.kind !== "preview" || busy) return
    setStep({ kind: "form", absenceId: step.absenceId })
    focusOn([byId(startedEdit ? UNTIL_ID : FROM_ID)])
  }

  /** The dates were refused for a reason the card has its own text for, else what the route says. */
  function refusedText(answer: { error?: string; code?: string; reply?: string } | null): string | undefined {
    const reason = RANGE_REFUSALS.find((r) => r === answer?.code)
    return reason ? t(`refused.${reason}`) : replyText(answer, tReplies)?.text
  }

  async function confirm() {
    if (step.kind !== "preview" || waiting || disabled) return
    setBusy(true)
    setErrors({})
    let answer: { absence?: AbsenceView; cancelledIds?: string[]; kept?: { registrationId: string }[]; error?: string; code?: string; reply?: string } | null = null
    let failed: string | null = null
    try {
      const res = await fetch(`/api/public/mes-inscriptions/${encodeURIComponent(token)}/absences`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromDay: step.range.fromDay, untilDay: step.range.untilDay, ...(step.absenceId ? { absenceId: step.absenceId } : {}) }),
      })
      answer = await res.json().catch(() => null)
      if (!res.ok || !answer?.absence) failed = refusedText(answer) ?? t("refused.failed")
    } catch {
      failed = t("offline")
    }
    setBusy(false)
    if (failed || !answer?.absence) {
      // Back to the dates, the reason under them: the person corrects or tries again.
      setStep({ kind: "form", absenceId: step.absenceId })
      const message = failed ?? t("refused.failed")
      setErrors({ form: message })
      focusOn([byId(startedEdit ? UNTIL_ID : FROM_ID)], t("error", { message }))
      return
    }
    const saved = answer.absence
    const cancelledIds = answer.cancelledIds ?? []
    const keptIds = new Set((answer.kept ?? []).map((k) => k.registrationId))
    const kept = registrations.filter((r) => keptIds.has(r.id)).map((r) => absenceLineText(line(r)))
    const text = absenceSavedText(saved, today, { cancelled: cancelledIds.length, kept: keptIds.size, changed: !!step.absenceId, team }, t)
    setAbsences((rows) => [...rows.filter((a) => a.id !== saved.id), saved].sort((a, b) => a.fromDay.localeCompare(b.fromDay)))
    setStep({ kind: "closed" })
    setResult({ text, kept })
    onCancelled(cancelledIds)
    focusOn([byId(RESULT_ID), byId(SECTION_TITLE_ID)], [text, ...kept].join(" "))
  }

  function askEnd(absence: AbsenceView) {
    if (disabled || waiting) return
    setResult(null)
    setEnding(absence.id)
    focusOn([byId(keepId(absence.id))])
  }

  function keepAbsence(absence: AbsenceView) {
    if (busy) return
    setEnding(null)
    focusOn([byId(endId(absence.id)), byId(SECTION_TITLE_ID)])
  }

  async function endIt(absence: AbsenceView) {
    if (waiting || disabled) return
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
        failed = replyText(body, tReplies)?.text ?? t("end.failed")
      }
    } catch {
      failed = t("offline")
    }
    setBusy(false)
    setEnding(null)
    if (failed) {
      setResult({ text: failed, kept: [], error: true })
      focusOn([byId(RESULT_ID), byId(endId(absence.id))], t("error", { message: failed }))
      return
    }
    const text = t(`end.${started ? "ongoing" : "coming"}.done`)
    setAbsences((rows) => rows.filter((a) => a.id !== absence.id))
    setResult({ text, kept: [] })
    focusOn([byId(RESULT_ID), byId(OPEN_ID), byId(SECTION_TITLE_ID)], text)
  }

  const plan = step.kind === "preview" ? absencePreview(registrations, step.range) : null
  const describedBy = (error?: string, id?: string) => [HINT_ID, id === FROM_ID && startedEdit ? STARTED_ID : null, error ? `${id}-error` : null, errors.form ? "org-absence-form-error" : null].filter(Boolean).join(" ")

  return (
    <section id={REGION_ID} aria-labelledby={SECTION_TITLE_ID} className="bg-white rounded-xl border border-gray-200 p-4">
      <h2 id={SECTION_TITLE_ID} tabIndex={-1} className="text-lg font-bold text-gray-900 focus:outline-none">{t("title")}</h2>
      <p role="status" className="sr-only">{status}</p>

      {result && (
        <div id={RESULT_ID} tabIndex={-1} className={`mt-3 rounded-lg border p-3 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-blue-600 forced-colors:border-[CanvasText] ${result.error ? "border-red-200 bg-red-50 text-red-900" : "border-green-200 bg-green-50 text-green-900"}`}>
          <p>{result.error ? t("error", { message: result.text }) : result.text}</p>
          {result.kept.length > 0 && (
            <>
              <ul role="list" className="mt-2 list-disc pl-5 space-y-1">
                {result.kept.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
              {contactEmail && (
                <p className="mt-2">{t.rich("saved.contact", { email: contactEmail, link: (email) => <a href={`mailto:${contactEmail}`} className={`font-medium text-blue-700 underline underline-offset-2 rounded ${focusRing}`}>{email}</a> })}</p>
              )}
            </>
          )}
        </div>
      )}

      {absences.length > 0 && (
        <ul role="list" className="mt-3 space-y-3">
          {absences.map((absence) => {
            const started = absenceStarted(absence, today)
            const range = absenceRangeText(absence, today, t)
            const end = started ? "ongoing" : "coming"
            const asking = ending === absence.id
            return (
              <li key={absence.id} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-base font-semibold text-gray-900">{range}</p>
                {absence.createdByType === "admin" && <p className="text-xs text-gray-700 mt-0.5">{t("byTeam", { team })}</p>}
                {!disabled && step.kind === "closed" && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button id={changeId(absence.id)} type="button" onClick={() => open(absence)} aria-disabled={waiting || undefined} className={quietButton}>
                      {t.rich("change", { range, hidden })}
                    </button>
                    <button
                      id={endId(absence.id)}
                      type="button"
                      onClick={() => askEnd(absence)}
                      aria-expanded={asking}
                      aria-controls={asking ? `org-absence-confirm-${absence.id}` : undefined}
                      aria-disabled={waiting || undefined}
                      className={`inline-flex items-center justify-center min-h-11 text-sm text-red-700 border border-red-300 rounded-lg px-3 py-1.5 hover:bg-red-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700`}
                    >
                      {t.rich(`end.${end}.named`, { range, hidden })}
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
                    <p id={`org-absence-confirm-title-${absence.id}`} className="text-sm font-medium text-red-800">{t(`end.${end}.title`)}</p>
                    <p id={`org-absence-confirm-desc-${absence.id}`} className="text-sm text-red-800">{t(`end.${end}.${hasSeries ? "textSeries" : "text"}`)}</p>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => endIt(absence)}
                        aria-disabled={waiting || undefined}
                        aria-busy={busy || undefined}
                        className="flex-1 inline-flex items-center justify-center min-h-11 bg-red-700 text-white rounded-lg py-1.5 text-sm font-medium hover:bg-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                      >
                        {busy ? t("end.sending") : t(`end.${end}.button`)}
                      </button>
                      <button id={keepId(absence.id)} type="button" onClick={() => keepAbsence(absence)} aria-disabled={busy || undefined} className={`flex-1 ${quietButton}`}>
                        {t("end.keep")}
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
          {absences.length === 0 && <p className="text-sm text-gray-700 mt-2 max-w-prose">{t(hasSeries ? "introSeries" : "intro")}</p>}
          <p className="text-sm mt-1"><DocMoreLink href={ABSENCE_DOC_LINK}>{t.rich("guide", { hidden })}</DocMoreLink></p>
          {!disabled && (
            <button id={OPEN_ID} type="button" onClick={() => open(null)} aria-disabled={waiting || undefined} className={`mt-3 ${secondaryButton}`}>
              {t(absences.length === 0 ? "open" : "openAnother")}
            </button>
          )}
        </>
      )}

      {step.kind === "form" && (
        <form noValidate onSubmit={preview} className="mt-3 space-y-3">
          <p id={HINT_ID} className="text-sm text-gray-700">{t("form.hint")}</p>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">{t("form.dates")}</legend>
            <div>
              <label htmlFor={FROM_ID} className="block text-sm font-medium text-gray-900">{t("form.from")}</label>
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
              {startedEdit && <p id={STARTED_ID} className="text-xs text-gray-700 mt-1">{t("form.started")}</p>}
              {errors.from && <p id={`${FROM_ID}-error`} className="text-sm text-red-800 mt-1">{t("error", { message: errors.from })}</p>}
            </div>
            <div>
              <label htmlFor={UNTIL_ID} className="block text-sm font-medium text-gray-900">{t("form.until")}</label>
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
              {errors.until && <p id={`${UNTIL_ID}-error`} className="text-sm text-red-800 mt-1">{t("error", { message: errors.until })}</p>}
            </div>
          </fieldset>
          {/* The length and the range in words, said once the dates settle (critique F6). Kept
              rendered while empty: a region that appears with its text may not be voiced. */}
          <p role="status" className={summary ? "text-sm text-gray-800" : "sr-only"}>
            {summary && <>{summary.text}{summary.warning && <> <span className="block font-semibold text-gray-900">{summary.warning}</span></>}</>}
          </p>
          {/* No live region: the focus goes to « Du », whose description reads this (said once). */}
          <p id="org-absence-form-error" className="text-sm text-red-800 empty:hidden">{errors.form ? t("error", { message: errors.form }) : ""}</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton}>{t("form.preview")}</button>
            <button type="button" onClick={close} className={quietButton}>{t("form.close")}</button>
          </div>
        </form>
      )}

      {step.kind === "preview" && plan && (
        <div className="mt-3 space-y-3">
          <p id={`${PREVIEW_TITLE_ID}-range`} className="text-sm font-semibold text-gray-900">{absencePreviewText(step.range, today, step.absenceId !== null, t)}</p>
          <p id={`${PREVIEW_TITLE_ID}-effects`} className="text-sm text-gray-800">{t(hasSeries ? "preview.effectsSeries" : "preview.effects")}</p>
          <h3 id={PREVIEW_TITLE_ID} tabIndex={-1} aria-describedby={`${PREVIEW_TITLE_ID}-range ${PREVIEW_TITLE_ID}-effects`} className="text-base font-semibold text-gray-900 focus:outline-none">{t("preview.title", { count: plan.cancel.length })}</h3>
          {plan.cancel.length > 0 ? (
            <ul role="list" aria-labelledby={PREVIEW_TITLE_ID} className="list-disc pl-5 space-y-2 text-sm">
              {plan.cancel.map((reg) => <AbsenceLineItem key={reg.id} line={line(reg)} />)}
            </ul>
          ) : (
            <p className="text-sm text-gray-700">{t("preview.empty")}</p>
          )}
          {plan.keep.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-gray-900">{t("preview.keep")}</h4>
              <ul role="list" className="mt-1 list-disc pl-5 space-y-2 text-sm">
                {plan.keep.map((reg) => <AbsenceLineItem key={reg.id} line={line(reg)} />)}
              </ul>
              <p className="text-sm text-gray-700 mt-1">{t("preview.keepContact", { team })}</p>
            </div>
          )}
          {plan.cancel.length > 0 && <p id={`${PREVIEW_TITLE_ID}-warning`} className="text-sm text-gray-800">{t("preview.warning", { count: plan.cancel.length, team })}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={confirm} aria-describedby={plan.cancel.length > 0 ? `${PREVIEW_TITLE_ID}-warning` : undefined} aria-disabled={waiting || undefined} aria-busy={busy || undefined} className={primaryButton}>
              {t(busy ? "preview.saving" : "preview.confirm")}
            </button>
            <button type="button" onClick={back} aria-disabled={busy || undefined} className={quietButton}>{t("preview.back")}</button>
          </div>
          <p role="status" className={busy ? "text-sm text-gray-700" : "sr-only"}>{busy ? t("preview.progress", { count: plan.cancel.length }) : ""}</p>
        </div>
      )}
    </section>
  )
}
