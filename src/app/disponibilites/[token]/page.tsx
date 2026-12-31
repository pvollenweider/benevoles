"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { teamNameOf } from "@/lib/team-name"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { useParams } from "next/navigation"
import { useFormatter, useLocale, useMessages, useTranslations } from "next-intl"
import { deadlineParts } from "@/i18n/format"
import French from "@/i18n/French"
import OrgPageFooter from "@/components/OrgPageFooter"
import OrgUnavailableNotice from "@/components/public/OrgUnavailableNotice"
import AvailabilityEditor, { type SaveOutcome } from "@/components/AvailabilityEditor"
import { announce } from "@/lib/announce"
import { isOrgUnavailable, orgUnavailableContact, orgUnavailableCopy } from "@/lib/org-lifecycle"
import { isTokenShaped, tokenPath } from "@/lib/token-path"
import { dayLabel } from "@/lib/spoken-time"
import { answerState, type AnswerState, type DayAnswerInput } from "@/lib/event-availability"
import { titleWithSiteName } from "@/lib/document-title"
import { availabilityLinkFailure } from "@/lib/availability-link-failure"
import { hoursText } from "@/lib/availability-refusal-text"
import { refusalText } from "./refusal-text"

type View = {
  event: { title: string; organizationName: string; datesLabel: string }
  timeZone: string
  dates: string[]
  deadline: string | null
  open: boolean
  state: AnswerState
  days: { date: string; ranges: { startTime: string; endTime: string }[] }[]
  /** A mission given by a publication (#1146, lot C): corrections stay possible, they cancel nothing. */
  correction?: { published: boolean; viaCorrection: boolean; until: string | null }
  contactEmail?: string | null
}

/** Why the page cannot show the answers: each with its own words (independent review, #1146). */
type Failure =
  | { kind: "not_found"; organizationName: string | null }
  | { kind: "too_many" }
  | { kind: "unavailable" }
  | { kind: "offline" }

const LINK = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

function Contact({ team, email }: { team: string; email: string | null }) {
  const t = useTranslations("availability.contact")
  return (
    <p className="text-sm text-gray-700" data-availability-contact="1">
      {email ? t.rich("address", { team, email, mail: (chunks) => <a href={`mailto:${email}`} className={LINK}>{chunks}</a> }) : t("reply", { team })}
    </p>
  )
}

/**
 * « Mes disponibilités pour [événement] » (#1146), the page of the link « Indiquer mes
 * disponibilités »: no account, phone first. The person's own answer only, never anyone else's.
 * After the deadline (owner decision 2), the answers are listed as text, not as disabled fields,
 * with whom to write to. A link that does not work, too many attempts and a lost connection each
 * say so in their own words (independent review).
 */
export default function MyAvailabilityPage() {
  const params = useParams()
  const token = params.token as string
  const [view, setView] = useState<View | null>(null)
  const [loading, setLoading] = useState(() => isTokenShaped(token))
  const [failure, setFailure] = useState<Failure | null>(() => (isTokenShaped(token) ? null : { kind: "not_found", organizationName: null }))
  const [orgUnavailable, setOrgUnavailable] = useState<{ contact: string | null } | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [retryStatus, setRetryStatus] = useState("")
  const [retried, setRetried] = useState(false)
  // The deadline passed while the page was open: said once, with focus on that sentence.
  const [closedNow, setClosedNow] = useState<{ lost: boolean } | null>(null)
  const closedRef = useRef<HTMLParagraphElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const url = tokenPath("/api/public/availability", token)
  const t = useTranslations("availability")
  const tCommon = useTranslations("common")
  const tUnavailable = useTranslations("orgUnavailable")
  const footerTexts = useMessages().footer
  const locale = useLocale()
  const format = useFormatter()

  /** What the link gives: the page, or why not; nothing is set here, so it can run from an effect. */
  type Loaded = { view: View } | { failure: Failure } | { orgUnavailable: { contact: string | null } }
  const fetchPage = useCallback(async (): Promise<Loaded> => {
    try {
      const r = await fetch(url!, { cache: "no-store" })
      const data = await r.json().catch(() => ({}))
      if (isOrgUnavailable(data)) return { orgUnavailable: { contact: orgUnavailableContact(data) } }
      if (!r.ok) {
        const kind = availabilityLinkFailure(r.status)
        return { failure: kind === "not_found" ? { kind, organizationName: typeof data.organizationName === "string" ? data.organizationName : null } : { kind } }
      }
      return { view: data as View }
    } catch {
      return { failure: { kind: "offline" } }
    }
  }, [url])

  const apply = useCallback((loaded: Loaded) => {
    if ("view" in loaded) { setFailure(null); setView(loaded.view) }
    else if ("failure" in loaded) setFailure(loaded.failure)
    else setOrgUnavailable(loaded.orgUnavailable)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!url) return
    let live = true
    void fetchPage().then((loaded) => { if (live) apply(loaded) })
    return () => { live = false }
  }, [url, fetchPage, apply])

  useEffect(() => {
    if (view) document.title = titleWithSiteName(t.markup("title", { eventTitle: view.event.title, event: (chunks) => chunks }))
    else if (failure) document.title = titleWithSiteName(t(`failure.${failure.kind}.title`))
  }, [view, failure, t])

  async function retry() {
    if (retrying) return
    setRetrying(true)
    setRetried(true)
    setRetryStatus("")
    const loaded = await fetchPage()
    // Rendered now, so the focus below finds the new page's title.
    flushSync(() => { apply(loaded); setRetrying(false) })
    const ok = !("failure" in loaded) || loaded.failure.kind === "not_found"
    // The page that replaced the button (answers, dead link, closed space): focus on its title.
    if (ok) { (titleRef.current ?? document.querySelector<HTMLElement>("main h1"))?.focus(); return }
    announce(setRetryStatus, t("failure.still"))
  }

  /** Shows the answers read-only (the form leaves under focus): focus on why, and what was kept. */
  function showClosed(next: View, lost: boolean) {
    flushSync(() => { setView(next); setClosedNow({ lost }) })
    closedRef.current?.focus()
  }

  async function save(days: DayAnswerInput[]): Promise<SaveOutcome> {
    const res = await fetch(url!, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ days }) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (res.status === 409 && data.code === "deadline_passed") {
        const fresh = await fetch(url!, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
        if (fresh && fresh.open === false) { showClosed(fresh as View, true); return { ok: true } }
      }
      if (res.status === 429) return { ok: false, error: t("refused.rate_limited") }
      return { ok: false, error: refusalText(t, locale, data), at: data.at }
    }
    if ((data as View).open === false) { showClosed(data as View, false); return { ok: true } }
    setView((v) => (v ? { ...v, ...(data as View) } : (data as View)))
    return { ok: true }
  }

  if (loading) return <main className="min-h-screen flex items-center justify-center"><p role="status" className="text-gray-700">{t("loading")}</p></main>
  if (orgUnavailable) return <OrgUnavailableNotice audience="volunteer" contact={orgUnavailable.contact} copy={orgUnavailableCopy("volunteer", tUnavailable)} focusHeading={retried} />
  if (failure || !view) {
    const f: Failure = failure ?? { kind: "not_found", organizationName: null }
    return (
      <>
        <main className="flex-1 bg-gray-50 flex items-center justify-center px-4 py-12 wrap-anywhere">
          <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 space-y-3" data-availability-failure={f.kind}>
            <h1 ref={titleRef} tabIndex={-1} className="text-lg font-semibold text-gray-900 outline-none">{t(`failure.${f.kind}.title`)}</h1>
            {f.kind === "not_found" && (
              <>
                <p className="text-sm text-gray-700">{t("failure.not_found.text")}</p>
                <Contact team={teamNameOf(f.organizationName, tCommon("team"))} email={null} />
              </>
            )}
            {f.kind !== "not_found" && (
              <>
                <p className="text-sm text-gray-700">{t(`failure.${f.kind}.text`)}</p>
                <button
                  type="button"
                  onClick={() => void retry()}
                  aria-disabled={retrying || undefined}
                  className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 aria-disabled:cursor-wait focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {t(retrying ? "failure.retrying" : "failure.retry")}
                </button>
                <p role="status" className={retryStatus ? "text-sm text-gray-800" : "sr-only"}>{retryStatus}</p>
              </>
            )}
          </div>
        </main>
        <div className="px-4"><OrgPageFooter texts={footerTexts} /></div>
      </>
    )
  }

  const byDate = new Map(view.days.map((d) => [d.date, d]))
  const published = !!view.correction?.published
  const correctionUntil = view.correction?.viaCorrection && view.correction.until ? view.correction.until : null
  const team = teamNameOf(view.event.organizationName, tCommon("team"))
  const until = (at: string) => deadlineParts(new Date(at), view.timeZone)
  const deadline = correctionUntil
    ? t("deadline.correction", until(correctionUntil))
    : view.deadline && t(view.open ? "deadline.open" : "deadline.passed", until(view.deadline))
  const answered = view.days.filter((d) => view.dates.includes(d.date)).length
  // The state is shown from what is stored, so it follows each save.
  const state = answerState(view.dates, view.days.map((d) => ({ date: d.date, rangeCount: d.ranges.length })))
  const editableUntil = correctionUntil ?? view.deadline
  const savedText = published ? t("saved.correction") : editableUntil ? t("saved.until", until(editableUntil)) : t("saved.open")

  function dayLine(date: string) {
    const named = { date: dayLabel(date), day: (chunks: ReactNode) => <span className="font-medium">{chunks}</span> }
    const ranges = byDate.get(date)?.ranges
    return ranges?.length
      ? t.rich("day.available", { ...named, hours: format.list(ranges.map((r) => hoursText(t, r))) })
      : t.rich(ranges ? "day.unavailable" : "day.none", named)
  }

  return (
    <>
      <main className="flex-1 bg-gray-50 px-4 py-8 wrap-anywhere">
        <div className="max-w-lg mx-auto space-y-4">
          <div className="space-y-1">
            <h1 ref={titleRef} tabIndex={-1} className="text-xl font-bold text-gray-900 outline-none">{t.rich("title", { eventTitle: view.event.title, event: (chunks) => <French locale={locale}>{chunks}</French> })}</h1>
            <p className="text-sm text-gray-700">{view.event.organizationName} · <French locale={locale}>{view.event.datesLabel.charAt(0).toUpperCase() + view.event.datesLabel.slice(1)}</French></p>
          </div>
          <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-2 text-sm text-gray-800">
            {view.open && <p>{t("intro", { team })}</p>}
            {/* Said once: after a deadline that just passed, the sentence under « Tes réponses » says it. */}
            {deadline && !closedNow && <p className="font-medium text-gray-900">{deadline}</p>}
            {published && view.open && <p data-availability-correction="1">{t("correctionNotice", { team })}</p>}
            <p className="text-gray-700">{view.open ? t("link.open") : t("link.closed", { team })}</p>
          </div>
          <section aria-labelledby="my-availability-answers" className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
            <h2 id="my-availability-answers" className="text-base font-semibold text-gray-900">{t("answers")}</h2>
            {closedNow && <p ref={closedRef} tabIndex={-1} className="text-sm font-medium text-gray-900 outline-none" data-availability-closed-now={closedNow.lost ? "lost" : "saved"}>{t(`closedNow.${published ? "correction" as const : "deadline" as const}${closedNow.lost ? "Lost" as const : "Saved" as const}`)}</p>}
            <p className="text-sm text-gray-700" data-availability-state={state}>{t(`state.${state}`, { count: answered, total: view.dates.length })}</p>
            {view.open ? (
              <AvailabilityEditor
                idPrefix="my-av"
                dates={view.dates}
                initialDays={view.days}
                submitLabel={t("save")}
                savedText={savedText}
                onSave={save}
              />
            ) : (
              <>
                <ul role="list" className="space-y-1 text-sm text-gray-900" data-availability-readonly="1">
                  {view.dates.map((date) => (
                    <li key={date}>{dayLine(date)}</li>
                  ))}
                </ul>
                <Contact team={team} email={view.contactEmail ?? null} />
              </>
            )}
          </section>
        </div>
      </main>
      <div className="px-4"><OrgPageFooter texts={footerTexts} /></div>
    </>
  )
}
