"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useLayoutEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import {
  ADMIN_ABSENCE_RANGE_ERRORS, absenceLastDay, absencesOverlap, checkAbsenceRange,
  type AbsenceRange, type AbsenceView,
} from "@/lib/volunteer-absence"
import { absenceLengthSummary, absenceSavingStatus, absencePreviewRange, absenceRangeLabel, absenceStarted } from "@/lib/volunteer-absence-copy"
import AbsenceLineItem from "@/components/AbsenceLineItem"
import DocTopicLink from "@/components/admin/DocTopicLink"
import { memberAbsenceConfirmWarning, MEMBER_ABSENCE_PREVIEW_EMPTY, memberAbsenceEffects, memberAbsenceEmailLine, memberAbsenceLineParts,
  MEMBER_ABSENCE_BACK, MEMBER_ABSENCE_CLOSE, MEMBER_ABSENCE_CONFIRM, MEMBER_ABSENCE_EMPTY, MEMBER_ABSENCE_END_DETAIL,
  MEMBER_ABSENCE_DOC_LINK, MEMBER_ABSENCE_HINT, MEMBER_ABSENCE_INTRO, MEMBER_ABSENCE_KEEP_NOTE, MEMBER_ABSENCE_KEEP_TITLE, MEMBER_ABSENCE_LOADING,
  MEMBER_ABSENCE_OPEN, MEMBER_ABSENCE_OPEN_ANOTHER, MEMBER_ABSENCE_PREVIEW, MEMBER_ABSENCE_STARTED, MEMBER_ABSENCE_TITLE,
  memberAbsenceEndButton, memberAbsenceEnded, memberAbsenceEndQuestion, memberAbsenceLine, memberAbsenceMailLine,
  memberAbsenceOrigin, memberAbsencePreviewTitle, memberAbsenceSaved, type MemberAbsenceLine,
} from "@/lib/member-absence-copy"

type Props = {
  memberId: string
  memberName: string
  today: string
  initialAbsences: AbsenceView[]
  /** Whether the member has an email address: the preview says if they will hear of it. */
  hasEmail?: boolean
  /** Whether they have regular sign-ups (a live series): mentioned only then. */
  hasSeries?: boolean
}

type Line = MemberAbsenceLine & { registrationId: string }
type Step =
  | { kind: "closed" }
  | { kind: "form"; absenceId: string | null }
  | { kind: "preview"; absenceId: string | null; range: AbsenceRange; cancel: Line[]; keep: Line[] }
type FieldErrors = { from?: string; until?: string; form?: string }
type Result = { text: string; kept: string[]; after?: string; error?: boolean }

const TITLE_ID = "member-absences-title"
const OPEN_ID = "member-absence-open"
const FROM_ID = "member-absence-from"
const UNTIL_ID = "member-absence-until"
const HINT_ID = "member-absence-hint"
const STARTED_ID = "member-absence-started"
const FORM_ERROR_ID = "member-absence-form-error"
const PREVIEW_TITLE_ID = "member-absence-preview-title"
const RESULT_ID = "member-absence-result"
const REGION_ID = "member-absences"
const changeId = (id: string) => `member-absence-change-${id}`
const endId = (id: string) => `member-absence-end-${id}`
const keepId = (id: string) => `member-absence-keep-${id}`
const byId = (id: string) => () => document.getElementById(id)

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const primaryButton = `inline-flex items-center justify-center min-h-10 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-lg px-4 py-1.5 hover:bg-blue-700 aria-disabled:opacity-60 ${focusRing}`
const secondaryButton = `inline-flex items-center justify-center min-h-10 text-sm font-medium text-blue-700 border border-blue-600 rounded-lg px-3 py-1.5 hover:bg-blue-50 aria-disabled:opacity-60 ${focusRing}`
const quietButton = `inline-flex items-center justify-center min-h-10 text-sm font-medium text-gray-800 border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-50 aria-disabled:opacity-60 ${focusRing}`
const dangerFocus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"

// 16px in the fields: iOS zooms into any smaller field on focus; a field in error keeps its red
// border while focused (the focus rule would make it blue).
const FIELD = "input mt-1 min-h-11 !text-base aria-[invalid=true]:!border-red-700"

/**
 * « Absences » on the member page (#1923, lot 5c): the organiser records, changes or ends a member's
 * long absence, with the same rules as the member's own page. The preview comes from the server
 * (POST preview, nothing written), the result says what the server really did, including whether
 * the member's email was queued. Each outcome is said once, by moving the focus to it; the one
 * status region only says the preview is being computed. After a write the page refreshes (the
 * chronology below gets the new fact) and the focus stays on the result.
 */
export default function MemberAbsences({ memberId, memberName, today, initialAbsences, hasEmail = true, hasSeries = false }: Props) {
  const t = useTranslations("memberActivity")
  const router = useRouter()
  const [absences, setAbsences] = useState(initialAbsences)
  const [step, setStep] = useState<Step>({ kind: "closed" })
  const [from, setFrom] = useState("")
  const [until, setUntil] = useState("")
  const [errors, setErrors] = useState<FieldErrors>({})
  const [busy, setBusy] = useState(false)
  const [loadingText, setLoadingText] = useState("")
  const [result, setResult] = useState<Result | null>(null)
  const [ending, setEnding] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<FocusCandidate[] | null>(null)
  const [summary, setSummary] = useState<{ text: string; warning: string | null } | null>(null)

  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    if (isFocusDropped(active) || document.getElementById(REGION_ID)?.contains(active)) focusFirstAvailable(focusRequest)
  }, [focusRequest])

  // The refresh after a write re-renders the page around this section (the list here already holds
  // what the server returned); a focus it dropped goes back to the result.
  useEffect(() => {
    if (result && isFocusDropped(document.activeElement)) focusFirstAvailable([byId(RESULT_ID)])
    // Only on a new list from the server: the result itself is read when it is set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAbsences])

  const editingId = step.kind !== "closed" ? step.absenceId : null
  const editing = editingId ? absences.find((a) => a.id === editingId) ?? null : null
  const startedEdit = !!editing && absenceStarted(editing, today)
  const fromValue = startedEdit && editing ? editing.fromDay : from
  // Settles before it is said: a native date field changes with every digit typed.
  useEffect(() => {
    const id = setTimeout(() => setSummary(step.kind === "form" ? absenceLengthSummary({ fromDay: fromValue, untilDay: until }, today) : null), 700)
    return () => clearTimeout(id)
  }, [fromValue, until, today, step.kind])

  function open(absence: AbsenceView | null) {
    if (busy) return
    setErrors({})
    setResult(null)
    setEnding(null)
    setFrom(absence?.fromDay ?? "")
    setUntil(absence?.untilDay ?? "")
    setStep({ kind: "form", absenceId: absence?.id ?? null })
    setFocusRequest([byId(absence && absenceStarted(absence, today) ? UNTIL_ID : FROM_ID)])
  }

  function close() {
    if (busy) return
    const absenceId = step.kind !== "closed" ? step.absenceId : null
    setStep({ kind: "closed" })
    setErrors({})
    setFocusRequest([byId(absenceId ? changeId(absenceId) : OPEN_ID), byId(OPEN_ID), byId(TITLE_ID)])
  }

  /** The server's rules, said under the field concerned, before asking it anything. */
  function check(): AbsenceRange | null {
    const e: FieldErrors = {}
    const checked = checkAbsenceRange({ fromDay: startedEdit ? today : fromValue || undefined, untilDay: until || undefined }, today)
    if (typeof checked === "string") {
      if (checked === "invalid") {
        if (!fromValue) e.from = t("absences.noFrom")
        if (!until) e.until = t("absences.noUntil")
        if (fromValue && until) e.from = ADMIN_ABSENCE_RANGE_ERRORS.invalid
      } else if (checked === "past") e.from = ADMIN_ABSENCE_RANGE_ERRORS.past
      else e.until = ADMIN_ABSENCE_RANGE_ERRORS[checked]
    } else {
      const range = startedEdit && editing ? { fromDay: editing.fromDay, untilDay: checked.untilDay } : checked
      if (absences.some((a) => a.id !== editing?.id && absencesOverlap(range, a))) e.from = ADMIN_ABSENCE_RANGE_ERRORS.overlap
      else {
        setErrors({})
        return range
      }
    }
    setErrors(e)
    setFocusRequest([byId(e.from && !startedEdit ? FROM_ID : UNTIL_ID)])
    return null
  }

  /** A refusal of the server, under the field it is about, or under the form. */
  function refused(code: unknown, error: string, absenceId: string | null) {
    setStep({ kind: "form", absenceId })
    const field = code === "order" || code === "too_long" ? "until" : code === "past" || code === "overlap" || code === "invalid" ? "from" : "form"
    setErrors({ [field === "from" && startedEdit ? "until" : field]: error })
    setFocusRequest([byId(field === "form" ? (startedEdit ? UNTIL_ID : FROM_ID) : field === "until" || startedEdit ? UNTIL_ID : FROM_ID)])
  }

  async function post(body: Record<string, unknown>): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
    const res = await fetch(`/api/admin/members/${encodeURIComponent(memberId)}/absences`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    return { ok: res.ok, data: await res.json().catch(() => null) }
  }

  async function preview(e: React.FormEvent) {
    e.preventDefault()
    if (step.kind !== "form" || busy) return
    const range = check()
    if (!range) return
    const absenceId = step.absenceId
    setBusy(true)
    setLoadingText(MEMBER_ABSENCE_LOADING)
    try {
      const { ok, data } = await post({ fromDay: range.fromDay, untilDay: range.untilDay, preview: true, ...(absenceId ? { absenceId } : {}) })
      if (!ok || !data || !Array.isArray(data.cancel)) {
        // A refusal about the dates: under its field, which takes the focus (read with its error).
        // Anything else: the alert under the form, the button keeping the focus.
        if (typeof data?.code === "string") refused(data.code, String(data.error), absenceId)
        else setErrors({ form: typeof data?.error === "string" ? data.error : t("absences.previewFailed") })
        return
      }
      setStep({ kind: "preview", absenceId, range: data.range as AbsenceRange, cancel: data.cancel as Line[], keep: (data.keep ?? []) as Line[] })
      setFocusRequest([byId(PREVIEW_TITLE_ID)])
    } catch {
      setErrors({ form: t("offline") })
    } finally {
      setBusy(false)
      setLoadingText("")
    }
  }

  function back() {
    if (step.kind !== "preview" || busy) return
    setStep({ kind: "form", absenceId: step.absenceId })
    setFocusRequest([byId(startedEdit ? UNTIL_ID : FROM_ID)])
  }

  async function confirm() {
    if (step.kind !== "preview" || busy) return
    const { range, absenceId } = step
    setBusy(true)
    let data: Record<string, unknown> | null = null
    let ok = false
    try {
      ({ ok, data } = await post({ fromDay: range.fromDay, untilDay: range.untilDay, ...(absenceId ? { absenceId } : {}) }))
    } catch {
      setBusy(false)
      refused(null, t("offline"), absenceId)
      return
    }
    setBusy(false)
    if (!ok || !data?.absence) {
      refused(data?.code, typeof data?.error === "string" ? data.error : t("absences.saveFailed"), absenceId)
      return
    }
    const saved = data.absence as AbsenceView
    const cancelled = (data.cancelled ?? []) as Line[]
    const kept = (data.kept ?? []) as Line[]
    const emailQueued = data.emailQueued === true
    setAbsences((rows) => [...rows.filter((a) => a.id !== saved.id), saved].sort((a, b) => a.fromDay.localeCompare(b.fromDay)))
    setStep({ kind: "closed" })
    setResult({
      text: memberAbsenceSaved(saved, today, cancelled.length, kept.length, !!absenceId, emailQueued),
      kept: kept.map((l) => memberAbsenceLine(l, today)),
      after: kept.length > 0 ? memberAbsenceMailLine(emailQueued) : undefined,
    })
    setFocusRequest([byId(RESULT_ID), byId(TITLE_ID)])
    router.refresh()
  }

  function askEnd(absence: AbsenceView) {
    if (busy) return
    setResult(null)
    setEnding(absence.id)
    setFocusRequest([byId(keepId(absence.id))])
  }

  function keepAbsence(absence: AbsenceView) {
    if (busy) return
    setEnding(null)
    setFocusRequest([byId(endId(absence.id)), byId(TITLE_ID)])
  }

  async function endIt(absence: AbsenceView) {
    if (busy) return
    const started = absenceStarted(absence, today)
    setBusy(true)
    let failed: string | null = null
    try {
      const res = await fetch(`/api/admin/members/${encodeURIComponent(memberId)}/absences/${encodeURIComponent(absence.id)}`, { method: "DELETE" })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        failed = typeof body?.error === "string" ? body.error : t("absences.changeFailed")
      }
    } catch {
      failed = t("offline")
    }
    setBusy(false)
    setEnding(null)
    if (failed) {
      setResult({ text: failed, kept: [], error: true })
      setFocusRequest([byId(RESULT_ID), byId(endId(absence.id))])
      return
    }
    setAbsences((rows) => rows.filter((a) => a.id !== absence.id))
    setResult({ text: memberAbsenceEnded(started), kept: [] })
    setFocusRequest([byId(RESULT_ID), byId(OPEN_ID), byId(TITLE_ID)])
    router.refresh()
  }

    const describedBy = (error: string | undefined, id: string) =>
    [HINT_ID, id === FROM_ID && startedEdit ? STARTED_ID : null, error ? `${id}-error` : null, errors.form ? FORM_ERROR_ID : null].filter(Boolean).join(" ")

  return (
    <section id={REGION_ID} aria-labelledby={TITLE_ID} className="bg-white rounded-xl border border-gray-200 p-4">
      <h2 id={TITLE_ID} tabIndex={-1} className="text-base font-semibold text-gray-900 focus:outline-none">{MEMBER_ABSENCE_TITLE}</h2>
      <p className="text-sm text-gray-700 mt-1 max-w-prose">{MEMBER_ABSENCE_INTRO} <DocTopicLink href={MEMBER_ABSENCE_DOC_LINK} about={t("absences.title")} /></p>

      {result && (
        <div id={RESULT_ID} tabIndex={-1} role="group" aria-label={t("absences.result")} className={`mt-3 rounded-lg border p-3 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-blue-600 forced-colors:border-[CanvasText] ${result.error ? "border-red-200 bg-red-50 text-red-900" : "border-green-200 bg-green-50 text-green-900"}`}>
          <p>{result.error ? t("absences.error", { message: result.text }) : result.text}</p>
          {result.kept.length > 0 && (
            <ul role="list" className="mt-2 list-disc pl-5 space-y-1">
              {result.kept.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
          )}
          {result.after && <p className="mt-2">{result.after}</p>}
        </div>
      )}

      {absences.length === 0 && step.kind === "closed" && !result && <p className="text-sm text-gray-700 mt-3">{MEMBER_ABSENCE_EMPTY}</p>}

      {absences.length > 0 && (
        <ul role="list" className="mt-3 divide-y divide-gray-200 border-y border-gray-200">
          {absences.map((absence) => {
            const started = absenceStarted(absence, today)
            const label = absenceRangeLabel(absence, today)
            const asking = ending === absence.id
            const confirmId = `member-absence-confirm-${absence.id}`
            return (
              <li key={absence.id} className="py-3">
                <p className="text-sm font-semibold text-gray-900">{label}</p>
                <p className="text-xs text-gray-700 mt-0.5">{memberAbsenceOrigin(absence.createdByType)}</p>
                {step.kind === "closed" && !asking && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button id={changeId(absence.id)} type="button" onClick={() => open(absence)} aria-disabled={busy || undefined} className={quietButton}>
                      {t.rich("absences.change", { label, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                    </button>
                    <button
                      id={endId(absence.id)}
                      type="button"
                      onClick={() => askEnd(absence)}
                      aria-disabled={busy || undefined}
                      className={`inline-flex items-center justify-center min-h-10 text-sm font-medium text-red-700 border border-red-300 rounded-lg px-3 py-1.5 hover:bg-red-50 aria-disabled:opacity-60 ${dangerFocus}`}
                    >
                      {memberAbsenceEndButton(started)}<span className="sr-only"> : {label}</span>
                    </button>
                  </div>
                )}
                {asking && (
                  <div
                    id={confirmId}
                    role="group"
                    aria-labelledby={`${confirmId}-title`}
                    aria-describedby={`${confirmId}-desc`}
                    onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); keepAbsence(absence) } }}
                    className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3 space-y-2 forced-colors:border-[CanvasText]"
                  >
                    <p id={`${confirmId}-title`} className="text-sm font-medium text-red-900">{memberAbsenceEndQuestion(started, memberName)}</p>
                    <p id={`${confirmId}-desc`} className="text-sm text-red-900">{MEMBER_ABSENCE_END_DETAIL}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void endIt(absence)}
                        aria-disabled={busy || undefined}
                       
                        className={`inline-flex items-center justify-center min-h-10 bg-red-700 text-white rounded-lg px-4 py-1.5 text-sm font-medium hover:bg-red-800 aria-disabled:opacity-60 forced-colors:border forced-colors:border-[ButtonText] ${dangerFocus}`}
                      >
                        {busy ? t("absences.sending") : memberAbsenceEndButton(started)}
                      </button>
                      <button id={keepId(absence.id)} type="button" onClick={() => keepAbsence(absence)} aria-disabled={busy || undefined} className={quietButton}>
                        {t("absences.keep")}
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
        <button id={OPEN_ID} type="button" onClick={() => open(null)} aria-disabled={busy || undefined} className={`mt-3 ${secondaryButton}`}>
          {absences.length === 0 ? MEMBER_ABSENCE_OPEN : MEMBER_ABSENCE_OPEN_ANOTHER}
        </button>
      )}

      {step.kind === "form" && (
        <form noValidate onSubmit={(e) => void preview(e)} className="mt-3 space-y-3">
          <p id={HINT_ID} className="text-sm text-gray-700">{MEMBER_ABSENCE_HINT}</p>
          <fieldset className="grid gap-3 sm:grid-cols-2 max-w-md">
            <legend className="sr-only">{t("absences.dates")}</legend>
            <div>
              <label htmlFor={FROM_ID} className="block text-sm font-medium text-gray-900">{t("absences.from")}</label>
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
                className={`${FIELD} ${startedEdit ? "bg-gray-100" : ""}`}
              />
              {startedEdit && <p id={STARTED_ID} className="text-xs text-gray-700 mt-1">{MEMBER_ABSENCE_STARTED}</p>}
              {errors.from && <p id={`${FROM_ID}-error`} className="text-sm text-red-800 mt-1">{t("absences.error", { message: errors.from })}</p>}
            </div>
            <div>
              <label htmlFor={UNTIL_ID} className="block text-sm font-medium text-gray-900">{t("absences.until")}</label>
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
                className={FIELD}
              />
              {errors.until && <p id={`${UNTIL_ID}-error`} className="text-sm text-red-800 mt-1">{t("absences.error", { message: errors.until })}</p>}
            </div>
          </fieldset>
          {/* The length and the range in words, said once the dates settle (critique F6). */}
          <p role="status" className="text-sm text-gray-800 empty:hidden">
            {summary && <>{summary.text}{summary.warning && <> <span className="block font-semibold text-gray-900">{summary.warning}</span></>}</>}
          </p>
          <p id={FORM_ERROR_ID} role="alert" className="text-sm text-red-800 empty:hidden">{errors.form ? t("absences.error", { message: errors.form }) : ""}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" aria-disabled={busy || undefined} className={primaryButton}>{MEMBER_ABSENCE_PREVIEW}</button>
            <button type="button" onClick={close} aria-disabled={busy || undefined} className={quietButton}>{MEMBER_ABSENCE_CLOSE}</button>
          </div>
        </form>
      )}

      {/* Always mounted: it only says the preview is being computed (the rest is said by focus). */}
      <p role="status" className="text-sm text-gray-700 empty:hidden mt-2">{loadingText}</p>

      {step.kind === "preview" && (
        <div className="mt-3 space-y-3">
          <p id={`${PREVIEW_TITLE_ID}-range`} className="text-sm font-semibold text-gray-900">{absencePreviewRange(step.range, today, step.absenceId !== null)}</p>
          <p id={`${PREVIEW_TITLE_ID}-effects`} className="text-sm text-gray-800">{memberAbsenceEffects(hasSeries)}</p>
          <h3 id={PREVIEW_TITLE_ID} tabIndex={-1} aria-describedby={`${PREVIEW_TITLE_ID}-range ${PREVIEW_TITLE_ID}-effects`} className="text-sm font-semibold text-gray-900 focus:outline-none">{memberAbsencePreviewTitle(step.cancel.length)}</h3>
          {step.cancel.length > 0 && (
            <ul role="list" aria-labelledby={PREVIEW_TITLE_ID} className="list-disc pl-5 space-y-2 text-sm">
              {step.cancel.map((l) => <AbsenceLineItem key={l.registrationId} line={memberAbsenceLineParts(l, today)} />)}
            </ul>
          )}
          {step.cancel.length === 0 && <p className="text-sm text-gray-700">{MEMBER_ABSENCE_PREVIEW_EMPTY}</p>}
          {step.keep.length > 0 && (
            <div>
              <h4 className="text-sm font-semibold text-gray-900">{MEMBER_ABSENCE_KEEP_TITLE} ({step.keep.length})</h4>
              <ul role="list" className="mt-1 list-disc pl-5 space-y-2 text-sm">
                {step.keep.map((l) => <AbsenceLineItem key={l.registrationId} line={memberAbsenceLineParts(l, today)} />)}
              </ul>
              <p className="text-sm text-gray-700 mt-1">{MEMBER_ABSENCE_KEEP_NOTE}</p>
            </div>
          )}
          <div id={`${PREVIEW_TITLE_ID}-before`} className="space-y-1">
            {memberAbsenceConfirmWarning(step.cancel.length) && <p className="text-sm text-gray-800">{memberAbsenceConfirmWarning(step.cancel.length)}</p>}
            <p className={`text-sm ${hasEmail ? "text-gray-800" : "font-semibold text-gray-900"}`}>{memberAbsenceEmailLine(memberName, hasEmail)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void confirm()} aria-describedby={`${PREVIEW_TITLE_ID}-before`} aria-disabled={busy || undefined} className={primaryButton}>
              {busy ? t("absences.saving") : MEMBER_ABSENCE_CONFIRM}
            </button>
            <button type="button" onClick={back} aria-disabled={busy || undefined} className={quietButton}>{MEMBER_ABSENCE_BACK}</button>
          </div>
          <p role="status" className="text-sm text-gray-700 empty:hidden">{busy ? absenceSavingStatus(step.cancel.length) : ""}</p>
        </div>
      )}
    </section>
  )
}
