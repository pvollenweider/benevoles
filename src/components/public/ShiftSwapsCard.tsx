"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTeamName } from "@/components/public/TeamNameContext"
import { useRegistrantWord } from "@/components/public/RegistrantWordContext"
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { refusalOf } from "@/i18n/refusal"
import { replyText } from "@/i18n/reply"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { deadlineMoment } from "@/lib/cancel-deadline"
import { rosterNameParts } from "@/lib/shift-roster-text"
import { RosterName } from "@/components/public/RosterName"
import { requireTokenPath } from "@/lib/token-path"
import DocMoreLink from "@/components/DocMoreLink"
import ShiftInfoList from "@/components/ShiftInfoList"
import { docHref, SECTION_DOC_LINKS } from "@/lib/help-links"
import type { MySwap, SwapOfferable, SwapShiftView, VolunteerSwapView } from "@/lib/shift-swap-view"
import { SWAPS_SECTION_ID, swapMission, swapWhen } from "@/lib/shift-swap-text"
import { swapReasonText } from "@/lib/shift-swap-reasons"

/**
 * « Échanger un créneau » (#1174) on the personal page: the person's own swap requests with
 * « Tu cèdes … / Tu reçois … », the confirmed shifts they can publish (« Je cherche à échanger ce
 * créneau »), and the requests of other people they could answer (the mission only, never a name).
 * Every action is a POST bound to the request's revision; the page loads nothing until the server
 * answered. Accepting asks first (alertdialog, « Non, garder mon créneau » focused). One action at
 * a time; the result is voiced by the card's status line, a failure by its alert, both mounted from
 * the first render; focus goes to the item's heading (or the card's) once the list is refreshed.
 * After a swap, `onShiftsChanged` reloads « Tous mes créneaux » quietly. Renders nothing while the
 * event has no swaps and the person no request.
 */

type Action = "publish" | "offer" | "confirm" | "decline" | "withdraw_offer" | "withdraw"

const REGION_ID = SWAPS_SECTION_ID
const TITLE_ID = "swaps-title"
const ENDED_ID = "swaps-ended-title"
const FALLBACK_ID = "swaps-fallback"
const itemTitleId = (requestId: string) => `swap-${requestId}-title`
const PRIMARY = "min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const SECONDARY = "min-h-11 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/** An answer of the swaps API, not an error body or anything else. */
function isView(v: unknown): v is VolunteerSwapView {
  const x = v as VolunteerSwapView | null
  return !!x && Array.isArray(x.mine) && Array.isArray(x.offers) && Array.isArray(x.publishable)
}

/** The refusals the card has its own text for (messages/fr/personal/shift-swaps.json, `error`); the others are the server's. */
const REFUSALS = ["revision", "failed"] as const

const srOnly = (chunks: ReactNode) => <span className="sr-only">{chunks}</span>

/** What is always in French, the association's words and the dates: marked in another language. */
function French({ children }: { children: ReactNode }) {
  const lang = frenchLang(useLocale())
  return lang ? <span lang={lang}>{children}</span> : <>{children}</>
}

/** « Bar, Soir, samedi 4 juillet, de 10h à 12h », and the place when it is asked for. */
function Shift({ shift, place = false }: { shift: SwapShiftView; place?: boolean }) {
  const tCommon = useTranslations("common")
  return <French>{swapMission(shift)}, {swapWhen(tCommon, shift)}{place && shift.locationDetails ? `, ${shift.locationDetails}` : ""}</French>
}

/** The other person of a request, printed « Jean D. » and said « Jean, initiale D ». */
function Name({ name }: { name: string | null }) {
  const t = useTranslations("shiftSwaps")
  const tRoster = useTranslations("shiftRoster")
  const parts = name ? rosterNameParts(name) : null
  if (!name) return <>{t("state.someone")}</>
  return <RosterName name={name} spoken={parts ? tRoster("spokenName", parts) : name} />
}

/** The state of a request alone, by side. */
function State({ m }: { m: MySwap }) {
  const t = useTranslations("shiftSwaps")
  if (m.status !== "offered") return <>{t(`state.${m.status}`)}</>
  return <>{t.rich(m.side === "requester" ? "state.offeredToYou" : "state.offeredByYou", { name: () => <Name name={m.otherName} /> })}</>
}

/** The sentence under the heading: what happens next, or what happened. */
function StateText({ m, timeZone }: { m: MySwap; timeZone: string }) {
  const t = useTranslations("shiftSwaps")
  const tCommon = useTranslations("common")
  const until = deadlineMoment(tCommon, new Date(m.deadline), timeZone)
  const own = m.endReason && t.has(`reason.${m.endReason}`) ? t(`reason.${m.endReason}`) : null
  const why = own ?? m.endMessage
  const reason = (text: string) => (own ? text : <French>{text}</French>)
  switch (m.status) {
    case "open": return <>{t("next.open", { until })}</>
    case "offered": return <>{t(m.side === "requester" ? "next.offeredToYou" : "next.offeredByYou", { until })}</>
    case "approval": return <>{t("next.approval", { until })}</>
    case "withdrawn":
    case "refused": return <>{why ? t.rich("next.notDoneWhy", { reason: () => reason(why) }) : t("next.notDone")}</>
    // The reason is a sentence of its own: it continues this one.
    case "impossible": return <>{why ? t.rich("next.impossibleWhy", { reason: () => reason(why.replace(/^./, (c) => c.toLowerCase()).replace(/\.$/, "")) }) : t("next.impossible")}</>
    default: return <>{t(`next.${m.status}`)}</>
  }
}

/** One shift: mission, day and hours, then its place and important information. */
function ShiftText({ shift }: { shift: SwapShiftView }) {
  const tCommon = useTranslations("common")
  return (
    <>
      <French><span className="font-medium text-gray-900">{swapMission(shift)}</span>, {swapWhen(tCommon, shift)}</French>
      <ShiftInfoList info={{ locationDetails: shift.locationDetails, instructions: shift.instructions }} className="mt-1 text-xs text-gray-700" />
    </>
  )
}

/** One of my shifts, to give; the rare one the server did not name is « un de tes créneaux ». */
function OwnShift({ shift }: { shift: SwapShiftView | null | undefined }) {
  const t = useTranslations("shiftSwaps")
  const tCommon = useTranslations("common")
  if (!shift) return <>{t("someShift")}</>
  return <French><span className="font-medium">{swapMission(shift)}</span>, {swapWhen(tCommon, shift)}</French>
}

/** « Tu cèdes » and « Tu reçois », stacked at every width. */
function GiveReceive({ gives, receives }: { gives: SwapShiftView; receives: SwapShiftView | null }) {
  const t = useTranslations("shiftSwaps")
  return (
    <dl className="mt-2 space-y-2 text-sm text-gray-800">
      <div>
        <dt className="text-xs font-semibold text-gray-700">{t("gives")}</dt>
        <dd className="break-words"><ShiftText shift={gives} /></dd>
      </div>
      {receives && (
        <div>
          <dt className="text-xs font-semibold text-gray-700">{t("receives")}</dt>
          <dd className="break-words"><ShiftText shift={receives} /></dd>
        </div>
      )}
    </dl>
  )
}

/** The heading of one of my requests: its state, then the shift I give (two of them stay apart). */
function ItemHeading({ m }: { m: MySwap }) {
  const t = useTranslations("shiftSwaps")
  return (
    <h4 id={itemTitleId(m.requestId)} tabIndex={-1} className="text-sm font-semibold text-gray-900 focus:outline-none">
      {t.rich("mine.heading", { state: () => <State m={m} />, shift: () => <Shift shift={m.gives} /> })}
    </h4>
  )
}

export default function ShiftSwapsCard({ token, timeZone, onShiftsChanged, refreshKey = 0 }: {
  token: string
  timeZone: string
  onShiftsChanged: () => void
  /** Bumped by the page after a change of its registrations (a withdrawal): the card reads again. */
  refreshKey?: number
}) {
  const t = useTranslations("shiftSwaps")
  const tCommon = useTranslations("common")
  /** On what is in French whatever the page's language. */
  const tReplies = useTranslations("replies")
  const ownLang = frenchLang(useLocale())
  const word = useRegistrantWord()
  const team = useTeamName()
  const [view, setView] = useState<VolunteerSwapView | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [choiceErrors, setChoiceErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  /** The failure is a sentence of the server the card has no text for: French. */
  const [frenchFailure, setFrenchFailure] = useState(false)
  // The failure of an action on one request, shown under its heading (where focus goes).
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({})
  const seq = useRef(0)

  // Focus to move once React committed the render it goes with, only while focus is still in the
  // card (or was dropped by an unmounted control); `after` runs once focus is settled.
  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; after?: () => void } | null>(null)
  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    if (isFocusDropped(active) || !!document.getElementById(REGION_ID)?.contains(active)) focusFirstAvailable(focusRequest.candidates)
    focusRequest.after?.()
  }, [focusRequest])

  async function load(): Promise<VolunteerSwapView | null> {
    const n = ++seq.current
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token) + "/swaps")
      if (!res.ok) return null
      const next = (await res.json()) as VolunteerSwapView
      if (n !== seq.current || !isView(next)) return null
      setView(next)
      return next
    } catch {
      return null
    }
  }

  useEffect(() => {
    const n = ++seq.current
    fetch(requireTokenPath("/api/public/registrations", token) + "/swaps")
      .then((r) => (r.ok ? r.json() : null))
      .then((next: VolunteerSwapView | null) => { if (isView(next) && n === seq.current) setView(next) })
      .catch(() => undefined)
  }, [token, refreshKey])

  const byId = (id: string) => () => document.getElementById(id)

  async function act(action: Action, body: Record<string, unknown>, opts: { key: string; requestId?: string; received?: SwapShiftView | null; trigger?: string }) {
    if (busy) return
    setBusy(opts.key)
    setError("")
    setItemErrors({})
    setFrenchFailure(false)
    // Voiced while the request runs; replaced by the result. Set at once: a frame later, it could
    // land after a request that failed immediately, and stay.
    setStatus(t("sending"))
    let res: Response | null = null
    let data: { ok?: boolean; requestId?: string; status?: string; error?: string; code?: string; reply?: string } = {}
    try {
      res = await fetch(requireTokenPath("/api/public/registrations", token) + "/swaps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...body }),
      })
      data = await res.json().catch(() => ({}))
    } catch {
      res = null
    }
    setBusy(null)
    setConfirming(null)
    if (!res) {
      setStatus("")
      setFocusRequest({ candidates: [opts.trigger ? byId(opts.trigger) : null, byId(TITLE_ID)], after: () => announce(setError, t("error.network")) })
      return
    }
    const next = await load()
    const requestId = data.requestId ?? opts.requestId
    const liveItem = !!requestId && !!next?.mine.some((m) => m.requestId === requestId && ["open", "offered", "approval"].includes(m.status))
    const endedItem = !!requestId && !!next?.mine.some((m) => m.requestId === requestId) && !liveItem
    const candidates = [liveItem ? byId(itemTitleId(requestId!)) : null, endedItem ? byId(ENDED_ID) : null, byId(TITLE_ID), byId(FALLBACK_ID)]
    if (!res.ok) {
      // The state moved on since the page loaded (another answer, a change of the organisation):
      // the refreshed item takes focus first, then says why nothing was done, under its heading.
      const refusal = refusalOf(data, REFUSALS, "failed")
      const reason = data.reply ? null : swapReasonText(data.code, t)
      const said = !("french" in refusal) ? { text: t(`error.${refusal.code}`), french: false }
        : reason !== null ? { text: reason, french: false } : replyText(data, tReplies) ?? { text: refusal.french, french: true }
      const message = said.text
      setFrenchFailure(said.french)
      setStatus("")
      setFocusRequest({ candidates, after: () => (liveItem ? announce((text) => setItemErrors({ [requestId!]: text }), message) : announce(setError, message)) })
      return
    }
    if (data.status === "applied") onShiftsChanged()
    setFocusRequest({ candidates, after: () => announce(setStatus, doneText(action, data.status, opts.received)) })
  }

  /** What the page says once an action went through (role=status). */
  function doneText(action: Action, result: string | undefined, received?: SwapShiftView | null): string {
    if (action !== "confirm") return t(`done.${action}`)
    if (result !== "applied") return t("done.approval")
    return received ? t("done.appliedShift", { shift: `${swapMission(received)}, ${swapWhen(tCommon, received)}` }) : t("done.applied")
  }

  function offer(o: SwapOfferable) {
    const chosen = o.registrationIds.length === 1 ? o.registrationIds[0] : choices[o.requestId]
    if (!chosen) {
      setChoiceErrors((e) => ({ ...e, [o.requestId]: t("error.choice") }))
      setFocusRequest({ candidates: [() => document.querySelector<HTMLInputElement>(`input[name="swap-give-${o.requestId}"]`)] })
      return
    }
    setChoiceErrors((e) => ({ ...e, [o.requestId]: "" }))
    void act("offer", { requestId: o.requestId, registrationId: chosen }, { key: `offer-${o.requestId}`, trigger: `swap-offer-${o.requestId}` })
  }

  const shown = !!view && (view.enabled || view.mine.length > 0)
  const live = view?.mine.filter((m) => ["open", "offered", "approval"].includes(m.status)) ?? []
  const ended = view?.mine.filter((m) => !["open", "offered", "approval"].includes(m.status)).slice(0, 5) ?? []
  const isBusy = busy !== null

  // One wrapper always mounted, its live regions first: a message is voiced even when the card
  // appears, empties or goes away with the action that announced it.
  return (
    <div id={REGION_ID} className="scroll-mt-4">
      <p role="status" className={status && status !== t("sending") ? "mb-2 text-sm text-green-800" : "sr-only"}>{status}</p>
      <p role="alert" lang={error && frenchFailure ? ownLang : undefined} className={error ? "mb-2 text-sm text-red-800" : "sr-only"}>{error}</p>
      <span id={FALLBACK_ID} tabIndex={-1} className="sr-only focus:outline-none">{t("title")}</span>
      {shown && view && (
    <section aria-labelledby={TITLE_ID} className="bg-white rounded-xl border border-gray-200 p-4 space-y-4" data-swaps-card="1">
      <div>
        <h2 id={TITLE_ID} tabIndex={-1} className="text-sm font-semibold text-gray-900 focus:outline-none">{t("title")}</h2>
        {view.enabled && <p className="mt-1 text-sm text-gray-700">{t(view.scope === "secteur" ? "introSectors" : "intro")}</p>}
        <p className="mt-1 text-sm text-gray-700">{t.rich("guide", { link: (chunks) => <DocMoreLink href={docHref(SECTION_DOC_LINKS.benevole.swapShift)}>{chunks}</DocMoreLink>, hidden: srOnly })}</p>
      </div>
      {isBusy && <p className="text-xs text-gray-700">{t("sending")}</p>}

      {live.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{t("mine.title")}</h3>
          <ul role="list" className="mt-2 space-y-3">
            {live.map((m) => {
              const deadlineId = `swap-${m.requestId}-deadline`
              const suffix = <span lang={ownLang} className="sr-only">, {swapMission(m.gives)}, {swapWhen(tCommon, m.gives)}</span>
              const open = confirming === m.requestId
              return (
                <li key={m.requestId} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                  <ItemHeading m={m} />
                  <p id={`swap-${m.requestId}-error`} lang={itemErrors[m.requestId] && frenchFailure ? ownLang : undefined} className={itemErrors[m.requestId] ? "mt-1 text-sm text-red-800" : "sr-only"}>{itemErrors[m.requestId] ?? ""}</p>
                  <GiveReceive gives={m.gives} receives={m.receives} />
                  <p id={deadlineId} className="mt-2 text-xs text-gray-700"><StateText m={m} timeZone={timeZone} /></p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {m.side === "requester" && m.status === "offered" && (
                      <>
                        <button id={`swap-accept-${m.requestId}`} type="button" className={PRIMARY} aria-describedby={itemErrors[m.requestId] ? `swap-${m.requestId}-error ${deadlineId}` : deadlineId} aria-expanded={!!m.receives && open} aria-controls={open && m.receives ? `swap-confirm-${m.requestId}` : undefined} aria-disabled={isBusy || undefined}
                          onClick={() => { if (isBusy) return; setConfirming(m.requestId); setFocusRequest({ candidates: [byId(`swap-keep-${m.requestId}`)] }) }}>
                          {t("mine.accept")}{suffix}
                        </button>
                        <button type="button" className={SECONDARY} aria-disabled={isBusy || undefined} onClick={() => act("decline", { requestId: m.requestId, revision: m.revision }, { key: `decline-${m.requestId}`, requestId: m.requestId })}>
                          {t("mine.refuse")}{suffix}
                        </button>
                      </>
                    )}
                    {m.side === "requester" && (
                      <button type="button" className={SECONDARY} aria-disabled={isBusy || undefined} onClick={() => act("withdraw", { requestId: m.requestId }, { key: `withdraw-${m.requestId}`, requestId: m.requestId })}>
                        {t("mine.withdraw")}{suffix}
                      </button>
                    )}
                    {m.side === "counterpart" && (
                      <button type="button" className={SECONDARY} aria-disabled={isBusy || undefined} onClick={() => act("withdraw_offer", { requestId: m.requestId, revision: m.revision }, { key: `withdraw-offer-${m.requestId}`, requestId: m.requestId })}>
                        {t("mine.withdrawOffer")}{suffix}
                      </button>
                    )}
                  </div>
                  {open && m.receives && (
                    <div id={`swap-confirm-${m.requestId}`} role="alertdialog" aria-labelledby={`swap-confirm-title-${m.requestId}`} aria-describedby={`swap-confirm-desc-${m.requestId}`}
                      onKeyDown={(e) => { if (e.key === "Escape" && !isBusy) { e.preventDefault(); setConfirming(null); setFocusRequest({ candidates: [byId(`swap-accept-${m.requestId}`)] }) } }}
                      className="mt-3 space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3">
                      <p id={`swap-confirm-title-${m.requestId}`} className="text-sm font-medium text-blue-950">{t("confirm.title")}</p>
                      <p id={`swap-confirm-desc-${m.requestId}`} className="text-sm text-blue-950">
                        {t.rich("confirm.shifts", { gives: () => <Shift shift={m.gives} />, receives: () => m.receives && <Shift shift={m.receives} place /> })}{" "}
                        {m.needsApproval ? t("confirm.approval", { team }) : t("confirm.now")}
                      </p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button type="button" className={PRIMARY} aria-disabled={isBusy || undefined} aria-busy={busy === `confirm-${m.requestId}` || undefined}
                          onClick={() => act("confirm", { requestId: m.requestId, revision: m.revision }, { key: `confirm-${m.requestId}`, requestId: m.requestId, received: m.receives, trigger: `swap-accept-${m.requestId}` })}>
                          {t("confirm.yes")}
                        </button>
                        <button id={`swap-keep-${m.requestId}`} type="button" className={SECONDARY} aria-disabled={isBusy || undefined}
                          onClick={() => { if (isBusy) return; setConfirming(null); setFocusRequest({ candidates: [byId(`swap-accept-${m.requestId}`)] }) }}>
                          {t("confirm.no")}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {view.enabled && view.publishable.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{t("publish.title")}</h3>
          <ul role="list" className="mt-2 space-y-2">
            {view.publishable.map((p) => {
              const shift = p.shift
              return (
                <li key={p.registrationId} className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-gray-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <p lang={ownLang} className="min-w-0 break-words text-sm text-gray-800"><span className="font-medium text-gray-900">{swapMission(shift)}</span>, {swapWhen(tCommon, shift)}</p>
                  <button type="button" className={`${SECONDARY} sm:shrink-0`} aria-disabled={isBusy || undefined}
                    onClick={() => act("publish", { registrationId: p.registrationId }, { key: `publish-${p.registrationId}` })}>
                    {t("publish.action")}<span lang={ownLang} className="sr-only">, {swapMission(shift)}, {swapWhen(tCommon, shift)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {view.enabled && view.offers.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{t("offers.title", { word })}</h3>
          <ul role="list" className="mt-2 space-y-3">
            {view.offers.map((o) => {
              const single = o.registrationIds.length === 1 ? o.registrationIds[0] : null
              const chosen = single ?? choices[o.requestId]
              const giving = chosen ? view.ownShifts[chosen] : null
              const until = deadlineMoment(tCommon, new Date(o.deadline), timeZone)
              const commitId = `swap-commit-${o.requestId}`
              const errorId = `swap-choice-error-${o.requestId}`
              return (
                <li key={o.requestId} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                  <h4 className="text-sm font-semibold text-gray-900">{t.rich("offers.heading", { shift: () => <Shift shift={o.shift} /> })}<span className="sr-only">{t("answerBefore", { until })}</span></h4>
                  <ShiftInfoList info={{ locationDetails: o.shift.locationDetails, instructions: o.shift.instructions }} className="mt-1 text-xs text-gray-700" />
                  {single ? (
                    <p className="mt-2 text-sm text-gray-800">{t.rich("offers.give", { shift: () => <OwnShift shift={giving} /> })}</p>
                  ) : (
                    <fieldset className="mt-2">
                      <legend className="text-sm font-medium text-gray-800">{t("offers.choose")}</legend>
                      {o.registrationIds.map((id) => {
                        const s = view.ownShifts[id]
                        return (
                          <label key={id} className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-gray-800 hover:bg-white">
                            <input type="radio" name={`swap-give-${o.requestId}`} value={id} required checked={choices[o.requestId] === id} className="h-5 w-5"
                              aria-describedby={choiceErrors[o.requestId] ? errorId : undefined}
                              onChange={() => { setChoices((c) => ({ ...c, [o.requestId]: id })); setChoiceErrors((e) => ({ ...e, [o.requestId]: "" })) }} />
                            <span className="min-w-0 break-words"><OwnShift shift={s} /></span>
                          </label>
                        )
                      })}
                      <p id={errorId} className={choiceErrors[o.requestId] ? "mt-1 text-sm text-red-800" : "sr-only"}>{choiceErrors[o.requestId] ?? ""}</p>
                    </fieldset>
                  )}
                  <p id={commitId} className="mt-2 text-xs text-gray-700">
                    {t("offers.terms", { until })}
                  </p>
                  <button id={`swap-offer-${o.requestId}`} type="button" className={`${PRIMARY} mt-2`} aria-describedby={commitId} aria-disabled={isBusy || undefined} onClick={() => offer(o)}>
                    {t("offers.action")}<span className="sr-only">, <Shift shift={o.shift} />{t("answerBefore", { until })}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {ended.length > 0 && (
        <div>
          <h3 id={ENDED_ID} tabIndex={-1} className="text-sm font-semibold text-gray-900 focus:outline-none">{t("ended.title")}</h3>
          <ul role="list" className="mt-2 space-y-1 text-sm text-gray-800">
            {ended.map((m) => (
              <li key={m.requestId} className="break-words">
                {t.rich("ended.item", { state: () => <span className="font-medium"><State m={m} /></span>, shift: () => <Shift shift={m.gives} /> })}{" "}
                {m.status !== "applied" ? <StateText m={m} timeZone={timeZone} /> : m.receives && t.rich("ended.received", { shift: () => m.receives && <Shift shift={m.receives} /> })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
      )}
    </div>
  )
}
