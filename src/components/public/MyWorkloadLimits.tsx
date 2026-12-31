"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTeamName } from "@/components/public/TeamNameContext"
import { useEffect, useRef, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { replyText } from "@/i18n/reply"
import { flushSync } from "react-dom"
import { announce } from "@/lib/announce"
import { fmtDuration } from "@/lib/signup-recap"
import { workloadFactText } from "@/lib/workload-texts"
import type { WorkloadFact } from "@/lib/workload-view"
import { personalFormFrom, personalValuesFromForm, type PersonalFormState } from "@/lib/workload-policy-form"
import { limitProblemText } from "@/lib/personal-limit-texts"
import { isMinimumField, PERSONAL_FIELDS, type PersonalField, type PersonalLimits, type PolicyProblem } from "@/lib/workload-policy"
import PersonalLimitsFields, { personalInputId, type PersonalLimitsTexts } from "@/components/workload/PersonalLimitsFields"

type State = { available: false } | { available: true; event: Record<PersonalField, number>; mine: PersonalLimits | null; organisation: PersonalLimits | null }

const ID = "my-wl"
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * « Mes limites » on the personal page (#1171, lot 2): the person may ask for limits stricter than
 * the event's, without any reason, and change or remove them; the organisation's own limits for
 * them are shown and stay (the stricter applies). Only while the event's protection is on. Neutral
 * style: nothing is wrong here.
 */
export default function MyWorkloadLimits({ token }: { token: string }) {
  const t = useTranslations("myPage.limits")
  const tReplies = useTranslations("replies")
  const tWorkload = useTranslations("workload")
  const ownLang = frenchLang(useLocale())
  const team = useTeamName()
  const texts: PersonalLimitsTexts = {
    field: {
      maxContinuousMinutes: t("field.maxContinuousMinutes"),
      minBreakMinutes: t("field.minBreakMinutes"),
      maxDailyMinutes: t("field.maxDailyMinutes"),
      minRestMinutes: t("field.minRestMinutes"),
      maxEventMinutes: t("field.maxEventMinutes"),
    },
    hours: t("hours"),
    minutes: t("minutes"),
    event: (duration, atLeast) => t(atLeast ? "event.atLeast" : "event.atMost", { duration }),
  }
  const [state, setState] = useState<State | null>(null)
  const [form, setForm] = useState<PersonalFormState>(() => personalFormFrom(null))
  const [errors, setErrors] = useState<Map<string, string>>(new Map())
  const [error, setError] = useState("")
  /** The failure is a sentence of the server: French. */
  const [frenchFailure, setFrenchFailure] = useState(false)
  /** So are the errors under the fields. */
  const [frenchProblems, setFrenchProblems] = useState(false)
  const [findings, setFindings] = useState<string[]>([])
  const [status, setStatus] = useState("")
  const [busy, setBusy] = useState(false)
  const saveRef = useRef<HTMLButtonElement>(null)
  /** Turned off by the answer to a change: the sentence that replaces the card takes focus, which reads it. */
  const offRef = useRef<HTMLParagraphElement>(null)
  const [turnedOff, setTurnedOff] = useState(false)
  const url = `/api/public/registrations/${token}/workload-limits`
  // Read once: another link of the same person (after a withdrawal) holds the same limits, and
  // reading again would replace what is being typed.
  const [firstUrl] = useState(url)

  useEffect(() => {
    let live = true
    fetch(firstUrl).then((r) => (r.ok ? r.json() : { available: false })).then((s: State) => {
      if (!live) return
      setState(s)
      if (s.available) setForm(personalFormFrom(s.mine))
    }).catch(() => { if (live) setState({ available: false }) })
    return () => { live = false }
  }, [firstUrl])

  if (!state) return null
  if (!state.available) {
    // Turned off while the page was open: said in place, never a section that vanishes under focus.
    return turnedOff ? <p ref={offRef} tabIndex={-1} className="text-sm text-gray-700 focus:outline-none">{t("off")}</p> : null
  }

  async function send(method: "PUT" | "DELETE") {
    if (busy) return
    setBusy(true); setError(""); setFindings([]); setStatus("")
    let res: Response | null = null
    try {
      res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: method === "PUT" ? JSON.stringify({ limits: personalValuesFromForm(form) }) : undefined })
    } catch { res = null }
    const data = res ? await res.json().catch(() => ({})) : {}
    setBusy(false)
    if (!res || !res.ok) {
      const sent: (PolicyProblem & { message: string })[] = Array.isArray(data.problems) ? data.problems : []
      // Said by the page when it knows every reason, else all by the server: one language at a time.
      const own = sent.map((p) => limitProblemText(p.reason, t))
      const known = own.every((text) => text !== null)
      const problems = sent.map((p, i) => ({ field: p.field as string, message: (known ? own[i] : null) ?? p.message }))
      const said = known ? problems[0]?.message : undefined
      const facts: WorkloadFact[] = Array.isArray(data.facts) ? data.facts : []
      const reasons = facts.map((f) => workloadFactText(f, tWorkload))
      flushSync(() => setErrors(new Map(problems.map((p) => [p.field, p.message]))))
      const first = problems.find((p) => p.field.startsWith("personal"))
      if (first) document.getElementById(personalInputId(ID, first.field))?.focus()
      const reply = facts.length === 0 && said === undefined ? replyText(data, tReplies) : null
      setFrenchFailure(!!reply?.french)
      setFrenchProblems(!known)
      // The reasons arrive with the sentence they explain: one announcement, in the same alert.
      announce((text) => { setError(text); setFindings(text ? reasons : []) }, reply?.text ?? said ?? t(facts.length > 0 ? "notRespected" : res ? "failed" : "offline"))
      return
    }
    if (!(data as State).available) {
      flushSync(() => { setState(data as State); setTurnedOff(true) })
      offRef.current?.focus()
      return
    }
    // « Retirer mes limites » disappears: focus goes to « Enregistrer mes limites ».
    flushSync(() => {
      setState(data as State)
      if ((data as State).available) setForm(personalFormFrom((data as { mine: PersonalLimits | null }).mine))
      setErrors(new Map())
    })
    if (method === "DELETE") saveRef.current?.focus()
    announce(setStatus, t(method === "DELETE" ? "removed" : "saved"))
  }

  /** « Durée maximale par journée de service : 8 h au plus », one line per limit set. */
  const organisationLimits = (limits: PersonalLimits) => PERSONAL_FIELDS.filter((f) => limits[f] !== undefined)
    .map((f) => t(isMinimumField(f) ? "atLeast" : "atMost", { field: texts.field[f], duration: fmtDuration(limits[f]!) }))

  return (
    <section aria-labelledby={`${ID}-title`} className="bg-white border border-gray-200 rounded-2xl p-4 text-sm text-gray-800 space-y-3" data-my-workload-limits="1">
      <h2 id={`${ID}-title`} className="text-sm font-semibold text-gray-900">{t("title")}</h2>
      <p>
        {t("text")}
      </p>
      {state.organisation && (
        <div>
          <p className="font-medium">{t("organisation", { team })}</p>
          <ul role="list" className="list-disc pl-5">{organisationLimits(state.organisation).map((l) => <li key={l}>{l}</li>)}</ul>
        </div>
      )}
      <form noValidate onSubmit={(e) => { e.preventDefault(); void send("PUT") }} className="space-y-3">
        <PersonalLimitsFields idPrefix={ID} form={form} onChange={(next) => { setForm(next); setErrors(new Map()) }} errors={errors} event={state.event} texts={texts} errorLang={frenchProblems ? ownLang : undefined} />
        <div className="flex flex-wrap gap-2">
          <button ref={saveRef} type="submit" aria-disabled={busy || undefined} className={`min-h-11 sm:min-h-6 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 ${busy ? "opacity-50" : ""} ${focusRing}`}>
            {busy ? t("saving") : t("save")}
          </button>
          {state.mine && (
            <button type="button" onClick={() => void send("DELETE")} aria-disabled={busy || undefined} className={`min-h-11 sm:min-h-6 px-3 py-2 text-sm font-medium text-red-700 hover:text-red-900 ${focusRing}`}>{t("remove")}</button>
          )}
        </div>
      </form>
      <div role="alert" className={error ? "space-y-3" : "sr-only"}>
        {error && <p lang={frenchFailure ? ownLang : undefined} className="text-sm text-red-700">{error}</p>}
        {findings.length > 0 && (
          <ul role="list" className="list-disc pl-5 space-y-0.5">{findings.map((f) => <li key={f}>{f}</li>)}</ul>
        )}
      </div>
      <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
    </section>
  )
}
