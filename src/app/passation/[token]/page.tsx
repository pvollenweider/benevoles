"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import { useParams } from "next/navigation"
import type { EventKind } from "@/lib/event-kind"
import OrgPageFooter from "@/components/OrgPageFooter"
import ModalShell from "@/components/admin/ModalShell"
import SignupQuestions, { type Answers } from "@/components/public/SignupQuestions"
import { tokenPath } from "@/lib/token-path"
import { titleWithSiteName } from "@/lib/document-title"
import type { HandoverRefusal } from "@/lib/series-handover"
import type { HandoverNeeds, HandoverProfileError } from "@/lib/series-handover-profile"
import {
  DATE_MARK_TEXT, HANDOVER_PAGE_TEXT as T, HANDOVER_PAGE_TITLES, datesHeading, datesWithChanges, dayLine, deadlineSentence,
  documentTitleFor, droppedSentence, keptSentence, offerTitle, previewSentences, refusalText, refuseQuestion, slotLine,
  type HandoverPageState,
} from "@/lib/series-handover-page"

type Days = { transfer: string[]; kept: string[]; dropped: string[] }
type Offer = {
  kind: "offer"
  holderName: string
  eventTitle: string
  eventKind: EventKind
  organizationName: string
  roleName: string
  startTime: string
  endTime: string
  days: Days
  expiresDay: string
  needs: HandoverNeeds
  convention: string | null
  approval: boolean
}
type Profile = { firstName: string; lastName: string; phone: string; birthDate: string; answers: Answers; conventionAccepted: boolean }

/** What the region under « Voir ce qui se passera » holds; replaced, never appended. */
type Result =
  | { kind: "preview"; days: Days; termsHash: string; needsApproval: boolean; changedFrom?: string[] }
  | { kind: "refused"; reason: HandoverRefusal }
  | { kind: "errors"; errors: HandoverProfileError[] }

const BTN = "min-h-11 rounded-xl px-4 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 aria-disabled:cursor-wait"
const PRIMARY = `${BTN} bg-blue-600 text-white hover:bg-blue-700`
const SECONDARY = `${BTN} border border-gray-300 bg-white text-gray-900 hover:bg-gray-50`
const INPUT = "mt-1 block w-full rounded-lg border border-gray-500 px-3 py-2 text-base text-gray-900 aria-[invalid=true]:border-red-600"
const LABEL = "block text-sm font-medium text-gray-900"
const SCROLL = "scroll-mt-6 scroll-mb-24"

/** Today in the person's calendar, to decide when a date needs its year. */
function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/** The id of a field, for its error line and the summary's link. */
const FIELD_ID = { firstName: "ho-first", lastName: "ho-last", phone: "ho-phone", birthDate: "ho-birth", convention: "ho-convention" } as const
const errorKey = (e: HandoverProfileError) => ("field" in e ? FIELD_ID[e.field] : `q-${e.questionId}`)

/** Focus a field by id; a choice question's id is on its group, so its first box takes the focus. */
function focusField(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  const target = el.matches("input, select, textarea, button") ? el : el.querySelector<HTMLElement>("input, select, textarea") ?? document.getElementById(`${id}-0`)
  target?.focus()
}

/**
 * « Reprendre un créneau » (#1923, lot 5d-3b): the page of the link a volunteer sent to someone to
 * take over all the dates of their weekly slot. No account. Opening the link reads; « Voir ce qui
 * se passera » checks for real and shows the outcome in one region, « Accepter » confirms it. What
 * is typed stays across every step. The page never shows a personal link: it travels by email.
 * Focus goes to the heading of each new state, to the heading of each new result, to the error
 * summary; a refusal by the rules is said in an alert, focus staying on the button.
 */
export default function HandoverPage() {
  const params = useParams()
  const token = params.token as string
  const url = tokenPath("/api/public/passation", token)
  const [state, setState] = useState<HandoverPageState>(url ? "loading" : "gone")
  const [offer, setOffer] = useState<Offer | null>(null)
  const [needs, setNeeds] = useState<HandoverNeeds | null>(null)
  const [profile, setProfile] = useState<Profile>({ firstName: "", lastName: "", phone: "", birthDate: "", answers: {}, conventionAccepted: false })
  const [result, setResult] = useState<Result | null>(null)
  /** A request that did not go through: said where the person acted, the outcome shown is kept. */
  const [failure, setFailure] = useState<{ text: string; at: "answer" | "refuse" } | null>(null)
  const [busy, setBusy] = useState<null | "preview" | "accept" | "refuse" | "retry">(null)
  const [refuseOpen, setRefuseOpen] = useState(false)
  const [showCharter, setShowCharter] = useState(false)
  const [retryStatus, setRetryStatus] = useState("")
  const titleRef = useRef<HTMLHeadingElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const previewButtonRef = useRef<HTMLButtonElement>(null)
  const refuseButtonRef = useRef<HTMLButtonElement>(null)
  const refuseQuestionRef = useRef<HTMLParagraphElement>(null)
  const charterTriggerRef = useRef<HTMLButtonElement>(null)
  const firstFieldRef = useRef<HTMLDivElement>(null)
  const loadedOnce = useRef(false)

  const load = useCallback(async (): Promise<{ state: HandoverPageState; offer?: Offer }> => {
    try {
      const r = await fetch(url!, { cache: "no-store" })
      if (r.status === 429) return { state: "too_many" }
      const data = await r.json().catch(() => null)
      if (r.status === 404 || data?.kind === "gone") return { state: "gone" }
      if (!r.ok || !data) return { state: "offline" }
      if (data.kind === "offer") return { state: "offer", offer: data as Offer }
      if (data.kind === "waiting" || data.kind === "applied") return { state: data.kind }
      return { state: "gone" }
    } catch {
      return { state: "offline" }
    }
  }, [url])

  /** A new state: its heading takes the focus (the announcement), and the tab its title. */
  const enter = useCallback((next: HandoverPageState, o?: Offer) => {
    flushSync(() => {
      if (o) { setOffer(o); setNeeds(o.needs) }
      setState(next)
    })
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!url || loadedOnce.current) return
    loadedOnce.current = true
    void load().then((l) => enter(l.state, l.offer))
  }, [url, load, enter])

  useEffect(() => {
    document.title = titleWithSiteName(documentTitleFor(state, offer?.holderName))
  }, [state, offer])

  async function retry() {
    if (busy) return
    setBusy("retry")
    setRetryStatus("")
    const l = await load()
    setBusy(null)
    // Still failing: focus stays on the button, the status says so.
    if (l.state === state) { setRetryStatus(T.retryFailed); return }
    enter(l.state, l.offer)
  }

  /** Any change to what is typed drops a shown outcome: « Accepter » never acts on other answers. */
  function edit(patch: Partial<Profile>) {
    setProfile((p) => ({ ...p, ...patch }))
    if (result) setResult(null)
    setFailure(null)
  }

  function profileBody() {
    if (!needs) return undefined
    return {
      ...(needs.name ? { firstName: profile.firstName, lastName: profile.lastName } : {}),
      ...(needs.phone ? { phone: profile.phone } : {}),
      ...(needs.birthDate ? { birthDate: profile.birthDate } : {}),
      ...(needs.questions.length > 0 ? { answers: profile.answers } : {}),
      ...(needs.convention ? { conventionAccepted: profile.conventionAccepted } : {}),
    }
  }

  async function post(body: unknown): Promise<{ status: number; data: Record<string, unknown> | null } | null> {
    try {
      const r = await fetch(url!, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" })
      return { status: r.status, data: await r.json().catch(() => null) }
    } catch {
      return null
    }
  }

  /** Shows a result in the region; a heading or summary takes the focus, an alert speaks itself. */
  function show(next: Result) {
    flushSync(() => setResult(next))
    if (next.kind === "preview" || next.kind === "errors") resultRef.current?.focus()
  }

  /** What every POST answer can mean apart from its own outcome. */
  function common(res: Awaited<ReturnType<typeof post>>, at: "answer" | "refuse" = "answer"): boolean {
    // Focus stays on the button pressed (still in the page); the alert says what happened.
    if (!res) { setFailure({ text: T.requestFailed, at }); return true }
    if (res.status === 429) { setFailure({ text: T.requestTooMany, at }); return true }
    if (res.status === 404 || res.data?.kind === "gone") { enter("gone"); return true }
    if (!res.data || res.status >= 400) { setFailure({ text: T.requestFailed, at }); return true }
    return false
  }

  function outcome(data: Record<string, unknown>, previous?: string[]) {
    switch (data.kind) {
      case "preview":
        show({ kind: "preview", days: data.days as Days, termsHash: data.termsHash as string, needsApproval: !!data.needsApproval, changedFrom: previous })
        return
      case "new_terms": {
        // The dates moved since the outcome shown: the new outcome, with what changed marked.
        const before = result?.kind === "preview" ? result.days.transfer : offer?.days.transfer ?? []
        const days = data.days as Days
        setOffer((o) => (o ? { ...o, days } : o))
        show({ kind: "preview", days, termsHash: data.termsHash as string, needsApproval: result?.kind === "preview" ? result.needsApproval : !!offer?.approval, changedFrom: before })
        return
      }
      case "refused":
        show({ kind: "refused", reason: data.reason as HandoverRefusal })
        return
      case "needs_profile": {
        const errors = (data.errors as HandoverProfileError[]) ?? []
        setNeeds(data.needs as HandoverNeeds)
        // Nothing to point at (the questions changed meanwhile): say so rather than nothing.
        if (errors.length === 0) { setResult(null); setFailure({ text: T.requestFailed, at: "answer" }); return }
        show({ kind: "errors", errors })
        return
      }
      case "applied": enter("applied"); return
      case "approval": enter("waiting"); return
      default: enter("gone")
    }
  }

  async function preview() {
    if (busy) return
    setBusy("preview")
    setFailure(null)
    const res = await post({ action: "preview", profile: profileBody() })
    setBusy(null)
    if (common(res)) return
    outcome(res!.data!)
  }

  async function accept() {
    if (busy || result?.kind !== "preview") return
    setBusy("accept")
    setFailure(null)
    const res = await post({ action: "accept", termsHash: result.termsHash, profile: profileBody() })
    setBusy(null)
    if (common(res)) return
    outcome(res!.data!)
  }

  function backToForm() {
    flushSync(() => setResult(null))
    const first = firstFieldRef.current?.querySelector<HTMLElement>("input, select, textarea")
    ;(first ?? previewButtonRef.current)?.focus()
  }

  function openRefuse() {
    flushSync(() => setRefuseOpen(true))
    refuseQuestionRef.current?.focus()
  }
  function cancelRefuse() {
    flushSync(() => setRefuseOpen(false))
    refuseButtonRef.current?.focus()
  }
  async function refuse() {
    if (busy) return
    setBusy("refuse")
    setFailure(null)
    const res = await post({ action: "refuse" })
    setBusy(null)
    if (common(res, "refuse")) return
    enter(res!.data!.kind === "refused_by_you" ? "refused_by_you" : "gone")
  }

  const h1 = "text-xl font-bold text-gray-900 outline-hidden break-words"
  const shell = (children: React.ReactNode) => (
    <>
      <main className="flex-1 bg-gray-50 px-4 py-8">
        <div className="max-w-lg mx-auto space-y-4">{children}</div>
      </main>
      <div className="px-4"><OrgPageFooter /></div>
    </>
  )

  if (state === "loading") return shell(<p role="status" className="text-sm text-gray-700">{T.loading}</p>)

  if (state !== "offer" || !offer || !needs) {
    const words: Record<Exclude<HandoverPageState, "offer" | "loading">, string> = {
      waiting: T.waiting, applied: T.applied, refused_by_you: T.refusedByYou, gone: T.gone, too_many: T.tooMany, offline: T.offline,
    }
    const s = state === "offer" ? "gone" : state
    return shell(
      <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3" data-handover-state={s}>
        <h1 ref={titleRef} tabIndex={-1} className={h1}>{HANDOVER_PAGE_TITLES[s]}</h1>
        <p className="text-sm text-gray-700">{words[s]}</p>
        {(s === "offline" || s === "too_many") && (
          <>
            <button type="button" onClick={() => void retry()} aria-disabled={busy === "retry" || undefined} className={PRIMARY}>
              {busy === "retry" ? T.retrying : T.retry}
            </button>
            <p role="status" className={retryStatus ? "text-sm text-gray-800" : "sr-only"}>{retryStatus}</p>
          </>
        )}
        {(s === "gone" || s === "refused_by_you") && (
          <p className="text-sm"><Link href="/" className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900">{T.home}</Link></p>
        )}
      </div>,
    )
  }

  const now = today()
  const errors = result?.kind === "errors" ? result.errors : []
  const errorOf = (id: string) => errors.find((e) => errorKey(e) === id)?.message
  const questionErrors = new Map(errors.flatMap((e) => ("questionId" in e ? [[e.questionId, e.message] as const] : [])))
  const kept = keptSentence(offer.days.kept, offer.holderName, now)
  const dropped = droppedSentence(offer.days.dropped, now)
  const asks = needs.name || needs.phone || !!needs.birthDate || needs.questions.length > 0 || needs.convention

  /** A text field with its own error line, tied by aria-describedby (with its hint when it has one). */
  const field = (id: string, label: string, input: React.InputHTMLAttributes<HTMLInputElement>, hint?: string) => {
    const message = errorOf(id)
    const describedBy = [hint ? `${id}-hint` : null, message ? `${id}-error` : null].filter(Boolean).join(" ") || undefined
    return (
      <div className={SCROLL}>
        <label htmlFor={id} className={LABEL}>{label}</label>
        {hint && <p id={`${id}-hint`} className="text-xs text-gray-700 mt-0.5">{hint}</p>}
        <input id={id} {...input} required aria-invalid={!!message} aria-describedby={describedBy} className={INPUT} />
        {message && <p id={`${id}-error`} className="text-xs text-red-700 mt-1"><span className="font-medium">Erreur :</span> {message}</p>}
      </div>
    )
  }

  const shownDays = result?.kind === "preview" && result.changedFrom
    ? datesWithChanges(result.changedFrom, result.days.transfer)
    : offer.days.transfer.map((day) => ({ day, mark: null }))

  return (
    <>
      {shell(
        <>
          <div className="space-y-1">
            <h1 ref={titleRef} tabIndex={-1} className={h1}>{offerTitle(offer.holderName)}</h1>
            <p className="text-sm text-gray-700 break-words">
              <span>{slotLine(offer)}</span><span aria-hidden="true"> · </span><span className="sr-only">, </span>
              <span>{offer.eventTitle}</span><span aria-hidden="true"> · </span><span className="sr-only">, </span>
              <span>{offer.organizationName}</span>
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-2 text-sm text-gray-800">
            <p className="font-medium text-gray-900">{deadlineSentence(offer.expiresDay, now)}</p>
            {offer.approval && <p>{T.approval}</p>}
          </div>

          <section aria-labelledby="ho-dates" className="bg-white border border-gray-200 rounded-2xl p-4 space-y-2">
            <h2 id="ho-dates" className="text-base font-semibold text-gray-900">{datesHeading(offer.days.transfer.length)}</h2>
            <ul role="list" className="space-y-1 text-sm text-gray-900" data-handover-days="1">
              {shownDays.map(({ day, mark }) => (
                <li key={day} className={mark === "removed" ? "text-gray-600 line-through" : undefined}>
                  {dayLine(day, now)}
                  {mark && <span className="no-underline ml-1 font-medium text-gray-900">({DATE_MARK_TEXT[mark]})</span>}
                </li>
              ))}
            </ul>
            {kept && <p className="text-sm text-gray-700">{kept}</p>}
            {dropped && <p className="text-sm text-gray-700">{dropped}</p>}
          </section>

          <section aria-labelledby="ho-answer" className="bg-white border border-gray-200 rounded-2xl p-4 space-y-4">
            <h2 id="ho-answer" className="text-base font-semibold text-gray-900">{asks ? T.formHeading : "Ta réponse"}</h2>
            {asks && (
              <form noValidate onSubmit={(e) => { e.preventDefault(); void preview() }} className="space-y-4">
                <p className="text-sm text-gray-700">{T.formIntro} Tous les champs sont obligatoires, sauf ceux marqués « facultatif ».</p>
                <div ref={firstFieldRef} className="space-y-4">
                  {needs.name && (
                    <>
                      {field(FIELD_ID.firstName, "Prénom", { type: "text", autoComplete: "given-name", value: profile.firstName, onChange: (e) => edit({ firstName: e.target.value }) })}
                      {field(FIELD_ID.lastName, "Nom", { type: "text", autoComplete: "family-name", value: profile.lastName, onChange: (e) => edit({ lastName: e.target.value }) })}
                    </>
                  )}
                  {needs.phone && field(FIELD_ID.phone, "Téléphone", { type: "tel", autoComplete: "tel", inputMode: "tel", value: profile.phone, onChange: (e) => edit({ phone: e.target.value }) })}
                  {needs.birthDate && field(
                    FIELD_ID.birthDate, "Date de naissance",
                    { type: "date", autoComplete: "bday", value: profile.birthDate, onChange: (e) => edit({ birthDate: e.target.value }) },
                    needs.birthDate.map((b) => `Âge minimum\u00a0: ${b.minAge} ans pour ${b.roleName}.`).join(" "),
                  )}
                  {needs.questions.length > 0 && (
                    <div className="space-y-4">
                      <SignupQuestions
                        questions={needs.questions}
                        answers={profile.answers}
                        onChange={(id, value) => edit({ answers: { ...profile.answers, [id]: value } })}
                        errors={questionErrors}
                      />
                    </div>
                  )}
                  {needs.convention && (
                    <div className={SCROLL}>
                      <div data-charter-row className="flex items-start gap-3 py-1">
                        <input
                          id={FIELD_ID.convention}
                          type="checkbox"
                          checked={profile.conventionAccepted}
                          aria-labelledby="ho-convention-text"
                          aria-invalid={!!errorOf(FIELD_ID.convention)}
                          aria-describedby={errorOf(FIELD_ID.convention) ? `${FIELD_ID.convention}-error` : undefined}
                          onChange={(e) => edit({ conventionAccepted: e.target.checked })}
                          className="mt-0.5 h-5 w-5 rounded border-gray-500 text-blue-600 cursor-pointer"
                        />
                        <span id="ho-convention-text" className="text-sm text-gray-700">
                          <label htmlFor={FIELD_ID.convention} className="cursor-pointer py-1">J&apos;ai lu et j&apos;accepte la</label>{" "}
                          <button ref={charterTriggerRef} type="button" onClick={() => setShowCharter(true)} className="text-blue-700 underline underline-offset-2 hover:text-blue-900">
                            convention des bénévoles
                          </button>
                          <span aria-hidden="true">.</span>
                        </span>
                      </div>
                      {errorOf(FIELD_ID.convention) && (
                        <p id={`${FIELD_ID.convention}-error`} className="text-xs text-red-700 mt-1"><span className="font-medium">Erreur :</span> {errorOf(FIELD_ID.convention)}</p>
                      )}
                    </div>
                  )}
                </div>
                <button ref={previewButtonRef} type="submit" aria-disabled={busy === "preview" || undefined} className={PRIMARY}>
                  {busy === "preview" ? T.previewing : T.preview}
                </button>
              </form>
            )}
            {!asks && (
              <button ref={previewButtonRef} type="button" onClick={() => void preview()} aria-disabled={busy === "preview" || undefined} className={PRIMARY}>
                {busy === "preview" ? T.previewing : T.preview}
              </button>
            )}

            {/* The outcome, always in the page so an alert placed in it is read. */}
            <div data-handover-result={result?.kind ?? "none"}>
              <div role="alert">
                {result?.kind === "refused" && <p className="text-sm text-red-800 font-medium">{refusalText(result.reason, offer?.eventKind)}</p>}
                {failure?.at === "answer" && <p className="text-sm text-red-800 font-medium">{failure.text}</p>}
              </div>
              {result?.kind === "errors" && result.errors.length > 0 && (
                <div ref={resultRef} tabIndex={-1} role="group" aria-labelledby="ho-errors" className={`rounded-xl border border-red-300 bg-red-50 p-4 outline-hidden ${SCROLL}`}>
                  <h3 id="ho-errors" className="text-sm font-semibold text-red-900">{T.errorsHeading}</h3>
                  <ul role="list" className="mt-2 space-y-1 text-sm">
                    {result.errors.map((e) => {
                      const id = errorKey(e)
                      return (
                        <li key={id}>
                          <a href={`#${id}`} onClick={(ev) => { ev.preventDefault(); focusField(id) }} className="inline-block py-0.5 text-red-900 underline underline-offset-2">
                            {e.message}
                          </a>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              {result?.kind === "preview" && (
                <div
                  ref={resultRef}
                  tabIndex={-1}
                  role="group"
                  aria-labelledby="ho-preview"
                  aria-describedby={result.changedFrom ? "ho-preview-changed" : undefined}
                  className={`rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-3 outline-hidden ${SCROLL}`}
                  data-handover-preview="1"
                >
                  <h3 id="ho-preview" className="text-sm font-semibold text-gray-900">{T.previewHeading}</h3>
                  {result.changedFrom && <p id="ho-preview-changed" className="text-sm font-medium text-gray-900">{T.newTerms}</p>}
                  {previewSentences({ count: result.days.transfer.length, holderName: offer.holderName, needsApproval: result.needsApproval }).map((s) => (
                    <p key={s} className="text-sm text-gray-800">{s}</p>
                  ))}
                  <div className="flex flex-wrap gap-3">
                    <button type="button" onClick={() => void accept()} aria-disabled={busy === "accept" || undefined} className={PRIMARY}>
                      {busy === "accept" ? T.accepting : T.accept}
                    </button>
                    <button type="button" onClick={backToForm} className={SECONDARY}>{T.edit}</button>
                  </div>
                </div>
              )}
            </div>
          </section>

          <div className="pt-2" onKeyDown={(e) => { if (e.key === "Escape" && refuseOpen) cancelRefuse() }}>
            {!refuseOpen ? (
              <button ref={refuseButtonRef} type="button" onClick={openRefuse} className={SECONDARY}>{T.refuse}</button>
            ) : (
              <div role="group" aria-labelledby="ho-refuse-q" className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
                <p id="ho-refuse-q" ref={refuseQuestionRef} tabIndex={-1} className="text-sm font-medium text-gray-900 outline-hidden">{refuseQuestion(offer.holderName)}</p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={cancelRefuse} className={SECONDARY}>{T.refuseCancel}</button>
                  <button type="button" onClick={() => void refuse()} aria-disabled={busy === "refuse" || undefined} className={`${BTN} bg-red-700 text-white hover:bg-red-800`}>
                    {busy === "refuse" ? T.refusing : T.refuseConfirm}
                  </button>
                </div>
                <div role="alert">{failure?.at === "refuse" && <p className="text-sm text-red-800 font-medium">{failure.text}</p>}</div>
              </div>
            )}
          </div>
        </>,
      )}
      {showCharter && offer.convention && (
        <ModalShell title="Convention des bénévoles" onClose={() => { setShowCharter(false); charterTriggerRef.current?.focus() }} closeOnBackdrop={false} panelClassName="max-w-lg">
          <div className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{offer.convention}</div>
          <div className="pt-4 mt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => { edit({ conventionAccepted: true }); setShowCharter(false); charterTriggerRef.current?.focus() }}
              className="w-full bg-blue-600 text-white rounded-xl py-2.5 text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              J&apos;ai lu et j&apos;accepte
            </button>
          </div>
        </ModalShell>
      )}
    </>
  )
}
