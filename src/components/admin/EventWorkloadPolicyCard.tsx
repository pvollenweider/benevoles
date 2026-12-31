"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useRef, useState } from "react"
import { flushSync } from "react-dom"
import { announce } from "@/lib/announce"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import WorkloadBenchmarks from "@/components/admin/WorkloadBenchmarks"
import PersonalLimitsEditor from "@/components/admin/PersonalLimitsEditor"
import WorkloadPolicyFields, { fieldInputId } from "@/components/admin/WorkloadPolicyFields"
import { PERSONAL_FIELDS, type EventHorizon, type PersonalField, type WorkloadBenchmark, type WorkloadPolicyValues, type PolicyProblem } from "@/lib/workload-policy"

const pickLimits = (v: WorkloadPolicyValues) => Object.fromEntries(PERSONAL_FIELDS.map((f) => [f, v[f]])) as Record<PersonalField, number>
import { problemText } from "@/lib/workload-policy-texts"
import {
  benchmarkAnnouncement, benchmarkFields, checkPolicyForm, peopleWithoutBirthDateText, shiftsWithoutPlaceText, policyFormFrom, policySummaryLines, policyValuesFromForm, problemsByField, SUGGESTED_FIELDS,
  withBenchmark, withWarningSuggestions, type PolicyFormState,
} from "@/lib/workload-policy-form"

type PersonFindings = { volunteerId: string; name: string; messages: string[] }

const ID = "event-wl"

/**
 * « Protection des pauses et de la charge » (#1171, beta), on the event's information page, like
 * the swaps card: its own route, apart from the autosaved event form. Every value is the
 * organiser's (empty = à compléter); the existing #465 warning settings can be filled in as
 * editable suggestions. The worked examples and the summary follow the fields (not live). « Aperçu »
 * judges the current programmes without saving; turning on or tightening is refused while one breaks
 * the limits, the people listed. Turning off asks first.
 */
export default function EventWorkloadPolicyCard({ eventId, initialEnabled, initialValues, initialIncomplete, initialFindings, timeZone, horizon, placesInfo, peopleWithoutBirthDate = 0 }: {
  eventId: string
  initialEnabled: boolean
  initialValues: WorkloadPolicyValues | null
  /** Enabled with a stored policy that does not read: nothing new is accepted. */
  initialIncomplete: boolean
  initialFindings: PersonFindings[]
  timeZone: string
  /** The event's service days when the page was loaded (the days-off example). */
  horizon: EventHorizon
  /** Live shifts without a place and active places (#1171, travel), when the page was loaded. */
  placesInfo?: { shiftsWithoutPlace: number; activePlaces: number }
  /** Committed people without a birth date (#1171, minors), when the page was loaded. */
  peopleWithoutBirthDate?: number
}) {
  const t = useTranslations("workloadProtection")
  const [enabled, setEnabled] = useState(initialEnabled)
  const [incomplete, setIncomplete] = useState(initialIncomplete)
  const [form, setForm] = useState<PolicyFormState>(() => policyFormFrom(initialValues))
  const [errors, setErrors] = useState<Map<string, string>>(new Map())
  const [busy, setBusy] = useState<"preview" | "save" | "off" | null>(null)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  // The people listed under the last answer: the current findings, a preview's, or a refusal's.
  const [people, setPeople] = useState<{ title: string; list: PersonFindings[] } | null>(
    initialFindings.length > 0 ? { title: t("current"), list: initialFindings } : null,
  )
  const [confirmOff, setConfirmOff] = useState(false)
  const [offError, setOffError] = useState<string | null>(null)
  const submitRef = useRef<HTMLButtonElement>(null)

  const checked = checkPolicyForm(form)
  // The event's saved limits, for the personal limits' help (what the server compares with).
  const [savedLimits, setSavedLimits] = useState<Record<PersonalField, number> | null>(() => (initialValues ? pickLimits(initialValues) : null))
  const summary = checked.ok ? policySummaryLines(t, checked.values) : []

  function change(next: PolicyFormState) {
    setForm(next)
    // A field typed again is no longer flagged until the next check.
    if (errors.size > 0) {
      const again = new Map(errors)
      if (next.serviceDayStart !== form.serviceDayStart) again.delete("serviceDayStart")
      for (const key of Object.keys(next) as (keyof PolicyFormState)[]) if (key !== "serviceDayStart" && key !== "offDay" && key !== "meal" && key !== "travel" && key !== "minors" && next[key] !== form[key]) again.delete(key)
      if (next.meal !== form.meal) for (const key of [...again.keys()]) if (key.startsWith("meal")) again.delete(key)
      if (next.travel !== form.travel) { again.delete("travel"); again.delete("travelMinutes") }
      if (next.minors !== form.minors) for (const key of [...again.keys()]) if (key.startsWith("minors")) again.delete(key)
      if (next.offDay.apply !== form.offDay.apply) again.delete("offDay")
      if (next.offDay.apply !== form.offDay.apply || next.offDay.minOffDays !== form.offDay.minOffDays || next.offDay.windowDays !== form.offDay.windowDays) {
        again.delete("offDayMinOffDays")
        again.delete("offDayWindowDays")
      }
      setErrors(again)
    }
  }

  /** Shows the problems under their fields and focuses the first one; true when there were none. */
  function showProblems(problems: PolicyProblem[]): boolean {
    if (problems.length === 0) return true
    const byField = problemsByField(t, problems)
    // Committed before the focus moves, so the field is read with its error.
    flushSync(() => setErrors(new Map(byField)))
    const first = problems.find((p) => p.field !== "version" && p.field !== "timeZone")
    if (first) document.getElementById(fieldInputId(ID, first.field))?.focus()
    else announce(setError, problemText(t, problems[0].say))
    return false
  }

  function fillSuggestions() {
    setForm(withWarningSuggestions(form))
    announce(setStatus, t("filledIn", { fields: SUGGESTED_FIELDS.map((f) => t(`labels.${f}`)).join(", ") }))
  }

  function applyBenchmark(b: WorkloadBenchmark) {
    setForm(withBenchmark(form, b))
    if (errors.size > 0) {
      const again = new Map(errors)
      for (const key of benchmarkFields(b)) again.delete(key)
      // The meal suggestion refills every row: their own errors go too.
      if (b.meal) for (const key of [...again.keys()]) if (key.startsWith("meal")) again.delete(key)
      setErrors(again)
    }
    announce(setStatus, benchmarkAnnouncement(t, b))
  }

  async function send(path: string, method: string, body: unknown) {
    const res = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    return { res, data }
  }

  async function preview() {
    if (busy) return
    setStatus(""); setError("")
    const local = checkPolicyForm(form)
    if (!local.ok) { showProblems(local.problems); return }
    setBusy("preview")
    try {
      const { res, data } = await send(`/api/admin/events/${eventId}/workload-policy/preview`, "POST", { values: local.values })
      setBusy(null)
      if (!res.ok) {
        if (Array.isArray(data.problems) && !showProblems(data.problems)) return
        announce(setError, typeof data.error === "string" ? data.error : t("previewFailed"))
        return
      }
      const list: PersonFindings[] = Array.isArray(data.findings) ? data.findings : []
      setPeople(list.length > 0 ? { title: t("previewOver"), list } : null)
      announce(setStatus, list.length === 0
        ? t("previewNone")
        : t("previewCount", { count: list.length }))
    } catch {
      setBusy(null)
      announce(setError, t("previewOffline"))
    }
  }

  async function save() {
    if (busy) return
    setStatus(""); setError("")
    const local = checkPolicyForm(form)
    if (!local.ok) { showProblems(local.problems); return }
    setBusy("save")
    try {
      const { res, data } = await send(`/api/admin/events/${eventId}/workload-policy`, "PUT", { enabled: true, values: policyValuesFromForm(form) })
      setBusy(null)
      if (res.ok) {
        const wasOn = enabled
        setEnabled(true)
        setIncomplete(false)
        if (local.ok) setSavedLimits(pickLimits(local.values))
        setErrors(new Map())
        setPeople(null)
        announce(setStatus, wasOn ? t("saved") : t("turnedOn"))
        return
      }
      if (res.status === 400 && Array.isArray(data.problems) && !showProblems(data.problems)) return
      if (res.status === 409 && Array.isArray(data.findings)) {
        setPeople({ title: t("toChange"), list: data.findings })
      }
      announce(setError, typeof data.error === "string" ? data.error : t("saveFailed"))
    } catch {
      setBusy(null)
      announce(setError, t("saveOffline"))
    }
  }

  async function switchOff() {
    setBusy("off")
    setOffError(null)
    try {
      const { res, data } = await send(`/api/admin/events/${eventId}/workload-policy`, "PUT", { enabled: false })
      setBusy(null)
      if (!res.ok) { setOffError(typeof data.error === "string" ? data.error : t("turnOffFailed")); return }
      // The opener (« Désactiver la protection ») disappears: focus goes to « Activer la protection ».
      flushSync(() => {
        setEnabled(false)
        setIncomplete(false)
        setPeople(null)
        setConfirmOff(false)
      })
      submitRef.current?.focus()
      announce(setStatus, t("turnedOff"))
    } catch {
      setBusy(null)
      setOffError(t("turnOffOffline"))
    }
  }

  return (
    <section id="protection-charge" aria-labelledby="event-wl-title" className="bg-white border border-gray-200 rounded-2xl p-5 space-y-4 scroll-mt-6" data-event-workload="1">
      <div className="space-y-1">
        <h2 id="event-wl-title" className="text-base font-semibold text-gray-900">
          {t.rich("title", { span: (chunks) => <span className="ml-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-700">{chunks}</span> })}
        </h2>
        <p className="text-sm text-gray-800" data-workload-state="1">
          <span className="font-medium">{enabled ? (incomplete ? t("state.incomplete") : t("state.on")) : t("state.off")}</span>
          {enabled && t(incomplete ? "state.incompleteMeans" : "state.onMeans")}
        </p>
        {people && people.list.length > 0 && (
          <p className="text-sm text-gray-800">
            {t.rich("toReview", { count: people.list.length, link: (chunks) => <a href="#event-wl-people" className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{chunks}</a> })}
          </p>
        )}
        <p className="text-xs text-gray-600">
          {t("intro", { timeZone })}
        </p>
      </div>

      <div>
        <button
          type="button"
          onClick={fillSuggestions}
          aria-describedby="event-wl-suggest-note"
          className="min-h-11 sm:min-h-6 rounded-xl border border-blue-600 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50"
        >
          {t("reuse.button")}
        </button>
        <p id="event-wl-suggest-note" className="mt-1 text-xs text-gray-600">
          {t("reuse.hint")}
        </p>
      </div>

      <WorkloadBenchmarks onUse={applyBenchmark} />

      <form noValidate onSubmit={(e) => { e.preventDefault(); void save() }} className="space-y-4">
        <WorkloadPolicyFields idPrefix={ID} form={form} onChange={change} errors={errors} horizon={horizon} places={placesInfo ? { text: shiftsWithoutPlaceText(t, placesInfo.shiftsWithoutPlace, placesInfo.activePlaces), href: `/admin/events/${eventId}/shifts#lieux` } : undefined} minorsNote={peopleWithoutBirthDateText(t, peopleWithoutBirthDate)} />

        {summary.length > 0 && (
          <div className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-800">
            <h3 className="text-sm font-semibold text-gray-900">{t("summary")}</h3>
            <ul role="list" className="mt-1 list-disc pl-5 space-y-0.5">
              {summary.map((line) => <li key={line}>{line}</li>)}
            </ul>
            <p className="mt-1 text-xs text-gray-600">{t("help.notCovered")}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void preview()} aria-disabled={busy !== null || undefined} className={`min-h-11 sm:min-h-6 rounded-xl border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 ${busy ? "opacity-50" : ""}`}>
            {busy === "preview" ? t("previewing") : t("preview")}
          </button>
          <button ref={submitRef} type="submit" aria-disabled={busy !== null || undefined} className={`min-h-11 sm:min-h-6 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 ${busy ? "opacity-50" : ""}`}>
            {busy === "save" ? t("saving") : enabled ? t("save") : t("turnOn")}
          </button>
          {enabled && (
            <button type="button" onClick={() => { if (!busy) { setOffError(null); setConfirmOff(true) } }} aria-disabled={busy !== null || undefined} className={`min-h-11 sm:min-h-6 px-3 py-2 text-sm font-medium text-red-700 hover:text-red-900 ${busy ? "opacity-50" : ""}`}>
              {t("turnOff")}
            </button>
          )}
        </div>
      </form>

      {/* Personal limits (#1171, lot 2): their own form, never nested in the card's; while on. */}
      {enabled && !incomplete && savedLimits && <PersonalLimitsEditor eventId={eventId} event={savedLimits} />}

      <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      <p role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error}</p>

      {people && (
        <div className="space-y-2" data-workload-people="1">
          <h3 id="event-wl-people" tabIndex={-1} className="text-sm font-semibold text-gray-900 scroll-mt-6 focus:outline-none">{people.title}</h3>
          <ul role="list" className="space-y-2">
            {people.list.map((p) => (
              <li key={p.volunteerId} className="rounded-xl border border-gray-200 px-3 py-2 text-sm">
                <p className="font-medium text-gray-900">{p.name}</p>
                <ul role="list" className="mt-0.5 list-disc pl-5 text-gray-700 space-y-0.5">
                  {p.messages.map((m) => <li key={m}>{m}</li>)}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      {confirmOff && (
        <ConfirmActionModal
          recap={{
            title: t("off.question"),
            lead: t("off.what"),
            lines: [t("off.kept"), t("off.logged")],
            confirmLabel: t("turnOff"),
            cancelLabel: t("off.keep"),
            danger: true,
          }}
          busy={busy === "off"}
          error={offError}
          onConfirm={() => void switchOff()}
          onCancel={() => setConfirmOff(false)}
        />
      )}
    </section>
  )
}
