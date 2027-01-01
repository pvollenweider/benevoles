"use client"

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { TeamNameProvider } from "@/components/public/TeamNameContext"
import { teamNameOf } from "@/lib/team-name"
import { RegistrantWordProvider } from "@/components/public/RegistrantWordContext"
import { registrantWordOf } from "@/lib/registrant-word"
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import PersonalLinkPanel from "@/components/PersonalLinkPanel"
import AllRegistrationsLinkCard from "@/components/public/AllRegistrationsLinkCard"
import DocMoreLink from "@/components/DocMoreLink"
import { SECTION_DOC_LINKS, docHref } from "@/lib/help-links"
import { WAITLIST_OFFER_HOURS } from "@/lib/waitlist-copy"
import { offerDeadlineText, waitlistStateText } from "@/lib/registration-state-texts"
import { fmtRange } from "@/lib/gantt-utils"
import { useParams } from "next/navigation"
import Link from "next/link"
import { useLocale, useMessages, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import OrgPageFooter from "@/components/OrgPageFooter"
import OrgUnavailableNotice from "@/components/public/OrgUnavailableNotice"
import { isOrgUnavailable, orgUnavailableContact, orgUnavailableCopy } from "@/lib/org-lifecycle"
import PushSubscribeButton from "@/components/PushSubscribeButton"
import ShiftInfoList from "@/components/ShiftInfoList"
import AvailabilityForm from "@/components/AvailabilityForm"
import { cancelUntil, withdrawDoneText, withdrawFailureText, withdrawKind, withdrawWhen, type WithdrawFailure } from "@/lib/withdraw-texts"
import WithdrawMessageField from "@/components/public/WithdrawMessageField"
import { announce } from "@/lib/announce"
import { removeStored, writeStored } from "@/lib/device-storage"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import MissionBriefCard from "@/components/public/MissionBriefCard"
import CalendarSubscribeCard from "@/components/public/CalendarSubscribeCard"
import { calendarCard, type CalendarFeedUrls } from "@/lib/calendar-card-copy"
import MyAnswersCard from "@/components/public/MyAnswersCard"
import ShiftRosterCard, { type RosterData } from "@/components/public/ShiftRosterCard"
import ReplacementPoolCard from "@/components/public/ReplacementPoolCard"
import MyShiftTaskLists from "@/components/public/MyShiftTaskLists"
import TeamNotesCard from "@/components/public/TeamNotesCard"
import ShiftSwapsCard from "@/components/public/ShiftSwapsCard"
import MyWorkloadCard from "@/components/public/MyWorkloadCard"
import MyWorkloadLimits from "@/components/public/MyWorkloadLimits"
import type { KeptAnswerRow, MyAnswerRow } from "@/lib/my-answers"
import type { AnswersEditState } from "@/lib/answer-changes"
import { MISSION_BRIEF_ID, nextConfirmedRegistration, type BriefEvent } from "@/lib/mission-brief"
import { APP_TIME_ZONE } from "@/lib/time-zone"
import { bottomLink, emptyPageLink } from "@/lib/personal-page-links"
import { cancelContacts, type SelfCancelReason } from "@/lib/cancel-deadline"
import { isTokenShaped, requireTokenPath, tokenPath } from "@/lib/token-path"
import LinkNotWorking from "@/components/public/LinkNotWorking"
import MySeriesCard, { seriesTitleId } from "@/components/public/MySeriesCard"
import { seriesStopKeepId, seriesStopTriggerId } from "@/components/public/SeriesStop"
import SeriesOfferPanel from "@/components/public/SeriesOfferPanel"
import { seriesPanelId } from "@/components/public/SeriesPanel"
import { SERIES_ARRIVAL_PARAM, seriesArrival } from "@/lib/series-arrival"
import type { WorkloadFact } from "@/lib/workload-view"
import { useRhythm } from "@/components/public/useRhythm"
import { seriesActionText, seriesArrivalText, seriesCreatedText, seriesSlotText, seriesStoppedText } from "@/lib/series-texts"
import { linkAfterStop, registrationsOutsideSeries, withDateCancelled, type PageSeries, type SeriesOffer, type StoppableSeries } from "@/lib/registration-series-copy"

type ShiftRef = {
  label: string
  date: string
  startTime: string
  /** The repeated slot's rule (#1921), to find the series offer the email's link asks for. */
  recurrenceId?: string | null
  endTime: string
  locationDetails?: string | null
  contactName?: string | null
  contactPhone?: string | null
  instructions?: string | null
  latitude?: number | null
  longitude?: number | null
  /** The event's day-of contact (#560), only on a confirmed shift without a contact of its own. */
  dayContactName?: string | null
  dayContactPhone?: string | null
  /** The role's sector leaders by name (#560), only on a confirmed shift. */
  sectorLeaderNames?: string[] | null
}

type RegistrationItem = {
  id: string
  editToken: string
  status: string
  waitingPosition?: number | null
  waitingExpiresAt?: string | null
  /**
   * Whether the volunteer can still cancel it by themself (#946), as the server saw it when the page
   * loaded: until the shift starts, or the event's earlier deadline for a confirmed place.
   */
  selfCancel?: { allowed: boolean; deadline?: string | null; reason?: SelfCancelReason; /** The server's refusal (409), shown in place of the reason. */ refused?: string }
  /** The series this date belongs to (#1921): shown in the series card, not as a card of its own. */
  seriesId?: string | null
  /** Held outside volunteering (#1929): said to the person, who can report a mistake. */
  outsideVolunteering?: boolean
  shift: ShiftRef
}

type PageData = {
  event: { id: string; title: string; slug: string } & BriefEvent
  volunteer: { firstName: string; lastName: string; email: string; availabilityPeriods?: string[]; availabilityNote?: string | null }
  registrations: RegistrationItem[]
  orgHomeUrl: string
  eventUrl: string
  /** The event's page (`?org=` locally), null once it is not published any more (#988). */
  eventPageUrl?: string | null
  /** Where to sign up for more shifts, with the volunteer's group link; null when no sign-up is possible (#988). */
  signUpUrl?: string | null
  timeZone?: string
  organizationName?: string
  registrantWord?: string
  /** The calendar subscription of this link (#961): read-only, never the personal link. */
  calendarFeed?: CalendarFeedUrls | null
  linkEmailedAt?: string | null
  contactEmail?: string | null
  /** Sanitised by the server (#1864). */
  confirmationHtml: string | null
  /** « Mes réponses » (#984): the event's questions with this volunteer's answers, in form order. */
  answers?: MyAnswerRow[]
  /** Answers kept for questions of postes no longer held (#1140), read-only. */
  keptAnswers?: KeptAnswerRow[]
  /** Whether they can still change from this page (#984): the withdrawals' lock. */
  answersEdit?: AnswersEditState
  /** Workload protection (#1171): the event's limits this programme no longer respects. */
  workloadFacts?: WorkloadFact[]
  /** Series of dates (#1921): the live ones, and the repeated slots the person could follow. */
  series?: PageSeries[]
  seriesOffers?: SeriesOffer[]
}

const WAITLIST_STEPS = ["notConfirmed", "order", "offer", "accept", "noAnswer"] as const
const srOnly = (chunks: ReactNode) => <span className="sr-only">{chunks}</span>

const LIST_TITLE_ID = "my-registrations-title"
const EMPTY_TITLE_ID = "my-registrations-empty-title"
const byId = (id: string) => () => document.getElementById(id)
const triggerId = (editToken: string) => `withdraw-${editToken}`
const cardId = (regId: string) => `registration-${regId}`
const closedId = (regId: string) => `cancel-closed-${regId}`

/** The roster card's data (#1068). Optional: a failure leaves the card out, never the page. */
async function fetchRoster(token: string): Promise<RosterData | null> {
  try {
    const res = await fetch(requireTokenPath("/api/public/registrations", token, "/roster"))
    return res.ok ? ((await res.json()) as RosterData) : null
  } catch {
    return null
  }
}

/**
 * Personal page of a volunteer (/my/[token]): their registrations on one event, each withdrawable
 * after an inline confirmation (#534). The confirmation takes focus when it opens and gives it back
 * to its trigger when it closes; a withdrawal keeps the confirmation open until the server answers,
 * then moves focus to a neighbouring card and announces the result once, or keeps the card and says
 * under it that nothing was withdrawn.
 */
export default function MyRegistrationPage() {
  const params = useParams()
  const token = params.token as string
  const t = useTranslations("myPage.page")
  const tLink = useTranslations("myPage.link")
  const tState = useTranslations("registrationState")
  const tStep = useTranslations("waitlistSteps")
  const tUnavailable = useTranslations("orgUnavailable")
  const { common, footer, push, shiftInfo } = useMessages()
  /** On what the association wrote, and on the dates. */
  const locale = useLocale()
  const ownLang = frenchLang(locale)
  const tWithdraw = useTranslations("withdrawal")
  const tSeries = useTranslations("series")
  const rhythm = useRhythm()
  const tBrief = useTranslations("missionBrief")

  const [data, setData] = useState<PageData | null>(null)
  // Not shaped like a token: no request, the page says the link is invalid straight away.
  const [loading, setLoading] = useState(() => isTokenShaped(token))
  // The server's reason, or no answer at all.
  const [error, setError] = useState<{ reply?: unknown; error?: unknown } | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  // What a cancelled registration's link may still stop (cancelled-link-series.ts).
  const [stoppable, setStoppable] = useState<StoppableSeries[]>([])
  // The organisation is deactivated or suspended: a page of its own, without any registration.
  const [orgUnavailable, setOrgUnavailable] = useState<{ contact: string | null; afterLoad?: boolean } | null>(null)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [pendingCancel, setPendingCancel] = useState<{ editToken: string } | null>(null)
  // A failed withdrawal's message, per registration id: shown under its card, the page stays.
  const [withdrawErrors, setWithdrawErrors] = useState<Record<string, string>>({})
  // The optional « Un mot pour … ? » (#559), reset whenever a confirmation opens.
  const [withdrawMessage, setWithdrawMessage] = useState("")
  // Page status: the result of a withdrawal, voiced once.
  const [statusText, setStatusText] = useState("")
  // « Qui est inscrit » (#1068), loaded once the page is; null = nothing to show.
  const [roster, setRoster] = useState<RosterData | null>(null)
  // The link every card reads and writes through: the page's own, or a live one of the same
  // volunteer once the page's registration was withdrawn (a cancelled link opens nothing).
  const [liveToken, setLiveToken] = useState(token)
  /** The page goes on through this link, or none is left: the event page finds it on this device too. */
  function goOnWith(link: string | null) {
    const key = `benevoles_token_${data?.event.slug}`
    if (link === null) { removeStored(key); return }
    if (link === liveToken) return
    setLiveToken(link)
    writeStored(key, link)
  }
  // Only the latest roster request may land: an older answer never brings back what a withdrawal
  // or a choice made since replaced.
  const rosterSeq = useRef(0)
  function reloadRoster(link: string) {
    const n = ++rosterSeq.current
    void fetchRoster(link).then((r) => { if (n === rosterSeq.current) setRoster(r) })
  }
  function replaceRoster(next: RosterData | null) {
    rosterSeq.current++
    setRoster(next)
  }

  // Focus to move, applied once React has committed the render it goes with (the confirmation
  // mounted, the card removed). Only while focus is still in the card the action came from, or was
  // dropped to <body> by an unmounted control: an answer that arrives after the user went elsewhere
  // on the page does not pull focus back. `after` runs once focus is settled.
  // The page just changed language: what was said in the other one goes, rather than stay as it was.
  const [saidIn, setSaidIn] = useState(locale)
  if (saidIn !== locale) {
    setSaidIn(locale)
    setStatusText("")
    setWithdrawErrors({})
  }
  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; regionId: string; after?: () => void } | null>(null)
  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    const inRegion = isFocusDropped(active) || !!document.getElementById(focusRequest.regionId)?.contains(active)
    if (inRegion) focusFirstAvailable(focusRequest.candidates)
    focusRequest.after?.()
  }, [focusRequest])

  // The series offer panel open under a card (#1921), see below.
  const [offerOpenFor, setOfferOpenFor] = useState<string | null>(null)

  // From the email « Confirme : venir chaque mardi » (#1921): `?serie=` opens that slot's panel
  // once, on the first data, then leaves the address (a reload or Back does not reopen it). Focus
  // goes to the panel only if the person is not already doing something on the page.
  const [arrivalFor, setArrivalFor] = useState<string | null>(null)
  const [arrivalFocus, setArrivalFocus] = useState(true)
  const [arrivalNote, setArrivalNote] = useState<string | null>(null)
  const arrivalApplied = useRef(false)
  // Called with the first data the page loads (not on the reloads after an action). An effect event:
  // as a dependency of the load below, it would fetch the page again after every render.
  const applyArrival = useEffectEvent((data: PageData) => {
    if (arrivalApplied.current) return
    arrivalApplied.current = true
    const url = new URL(window.location.href)
    const asked = url.searchParams.get(SERIES_ARRIVAL_PARAM)
    if (!asked) return
    url.searchParams.delete(SERIES_ARRIVAL_PARAM)
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)
    const arrival = seriesArrival(asked, data)
    const focused = arrival.kind === "open" && isFocusDropped(document.activeElement)
    if (arrival.kind === "open") {
      setPendingCancel(null)
      setArrivalFocus(focused)
      setArrivalFor(arrival.registrationId)
      setOfferOpenFor(arrival.registrationId)
    }
    const note = seriesArrivalText(arrival, focused, tSeries)
    if (note) {
      setArrivalNote(note)
      announce(setStatusText, note)
    }
  })
  useEffect(() => {
    const url = tokenPath("/api/public/registrations", token)
    if (!url) return
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        if (isOrgUnavailable(d)) {
          setOrgUnavailable({ contact: orgUnavailableContact(d) })
        } else if (d.error) {
          setStoppable(Array.isArray(d.stoppable) ? d.stoppable : [])
          setError(d)
        } else {
          setData(d)
          applyArrival(d)
          // The optional roster (#1068) only for a link that opened the page, and never holding
          // the page up: an unknown or cancelled link is looked up once, as before.
          reloadRoster(token)
          if (d.event?.slug) {
            // Never throws: a browser that refuses storage still shows the page (#1556).
            writeStored(`benevoles_token_${d.event.slug}`, token)
          }
        }
        setLoading(false)
      })
      .catch(() => {
        setLoadFailed(true)
        setLoading(false)
      })
  }, [token])

  // After a swap (#1174) the page's registrations changed: reloaded quietly (no announcement, the
  // swap card says what was done), with the roster that depends on them. Only the latest lands.
  const pageSeq = useRef(0)
  const [swapsKey, setSwapsKey] = useState(0)
  /**
   * `after` runs once the new data is in, to move focus and say what changed (#1921). The action
   * it follows already succeeded: a superseded reload hands it to the next one, a failed one still
   * runs it (on the data the page has). `gone` replaces that data when the link opens nothing any
   * more: the action cancelled the person's last registrations. It waits with `after`.
   */
  const afterReload = useRef<(() => void)[]>([])
  const goneAfterReload = useRef<((d: PageData) => PageData) | null>(null)
  const reloading = useRef(false)
  function reloadPage(after?: () => void, { link = liveToken, gone }: { link?: string; gone?: (d: PageData) => PageData } = {}) {
    const url = tokenPath("/api/public/registrations", link)
    if (!url) { after?.(); return }
    if (after) afterReload.current.push(after)
    if (gone) goneAfterReload.current = gone
    const n = ++pageSeq.current
    reloading.current = true
    const flush = () => {
      reloading.current = false
      goneAfterReload.current = null
      const pending = afterReload.current
      afterReload.current = []
      for (const fn of pending) fn()
    }
    void fetch(url).then(async (r) => ({ status: r.status, d: await r.json() })).then(({ status: code, d }) => {
      if (n !== pageSeq.current) return
      const nothingLeft = goneAfterReload.current
      if (code === 404 && nothingLeft) {
        setData((prev) => prev ? nothingLeft(prev) : prev)
        replaceRoster(null)
        flush()
        return
      }
      if (d?.error || isOrgUnavailable(d)) { flush(); return }
      // A confirmation open on a registration still there stays open.
      setPendingCancel((p) => (p && (d.registrations ?? []).some((r: RegistrationItem) => r.editToken === p.editToken) ? p : null))
      setData(d)
      reloadRoster(link)
      flush()
    }).catch(() => { if (n === pageSeq.current) flush() })
  }

  // Series of dates (#1921): the offer panel open under a card (one at a time, never with that
  // card's cancel confirmation), the unfolded parts of each series card, the open stop confirmation.
  const [seriesOpen, setSeriesOpen] = useState<Record<string, { ahead: boolean; past: boolean }>>({})
  const [stopOpenFor, setStopOpenFor] = useState<string | null>(null)
  const offerTriggerId = (registrationId: string) => `series-offer-trigger-${registrationId}`

  function openOffer(regId: string) {
    setPendingCancel(null)
    setArrivalFor(null)
    setOfferOpenFor(regId)
  }

  function closeOffer(regId: string) {
    setOfferOpenFor(null)
    setArrivalFor(null)
    setArrivalNote(null)
    setFocusRequest({ candidates: [byId(offerTriggerId(regId)), byId(LIST_TITLE_ID)], regionId: cardId(regId) })
  }
  function seriesCreated(regId: string, created: { seriesId: string; produced: { registered: number; waiting: number; requested: number; refused: number } }) {
    setOfferOpenFor(null)
    setArrivalFor(null)
    setArrivalNote(null)
    reloadPage(() => {
      setSeriesOpen((s) => ({ ...s, [created.seriesId]: { ahead: false, past: false } }))
      setFocusRequest({
        candidates: [byId(seriesTitleId(created.seriesId)), byId(LIST_TITLE_ID)],
        regionId: cardId(regId),
        after: () => announce(setStatusText, seriesCreatedText(created.produced, tSeries)),
      })
    })
  }
  function seriesStopped(seriesId: string, result: { cancelled: number; kept: string[] }) {
    setSwapsKey((k) => k + 1)
    setStopOpenFor(null)
    // The stop may have cancelled the page's own link: the page goes on through one still live.
    const link = data ? linkAfterStop(data, seriesId, result.kept, liveToken) : null
    goOnWith(link)
    reloadPage(() => {
      setFocusRequest({
        // The stop may cancel the person's last registrations: the page then has its empty view.
        candidates: [byId(LIST_TITLE_ID), byId(EMPTY_TITLE_ID)],
        regionId: `series-card-${seriesId}`,
        after: () => announce(setStatusText, seriesStoppedText(result, tSeries)),
      })
    }, link ? { link } : { gone: (d) => ({ ...d, registrations: [], series: (d.series ?? []).filter((s) => s.id !== seriesId) }) })
  }

  /** Whom to tell when a shift can't be cancelled online any more. */
  function contactsOf(reg: RegistrationItem) {
    return cancelContacts(reg.shift, data!.contactEmail, { ...shiftInfo, organisation: tLink("contact", { team: teamNameOf(data!.organizationName, common.team) }) })
  }

  function setWithdrawError(regId: string, text: string | null) {
    setWithdrawErrors((prev) => {
      const next = { ...prev }
      if (text) next[regId] = text
      else delete next[regId]
      return next
    })
  }

  /** Opens the card's confirmation (or brings focus back into it) with focus on « Non, garder ». */
  function openConfirm(reg: RegistrationItem) {
    if (cancelling) return
    setWithdrawError(reg.id, null)
    setWithdrawMessage("")
    setOfferOpenFor(null)
    setPendingCancel({ editToken: reg.editToken })
    setFocusRequest({
      candidates: [byId(`cancel-keep-${reg.id}`), byId(triggerId(reg.editToken))],
      regionId: cardId(reg.id),
    })
  }

  /** « Non, garder » or Escape: closes the confirmation, focus back on its trigger. */
  function keep(reg: RegistrationItem) {
    if (cancelling) return
    setPendingCancel(null)
    setFocusRequest({ candidates: [byId(triggerId(reg.editToken)), byId(LIST_TITLE_ID)], regionId: cardId(reg.id) })
  }

  async function withdraw(reg: RegistrationItem) {
    if (cancelling || !data) return
    // The neighbours, recorded before the list changes: focus goes to one of them on success.
    const list = data.registrations
    const i = list.findIndex((r) => r.editToken === reg.editToken)
    const next = list[i + 1]?.editToken
    const prev = list[i - 1]?.editToken
    setCancelling(reg.editToken)

    // The page-level error is for the initial load only: a failed withdrawal keeps the page.
    let failure: WithdrawFailure | null = null
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", reg.editToken), {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: withdrawMessage }),
      })
      if (!res.ok) {
        const body = res.status === 409 || res.status === 403 ? await res.json().catch(() => null) : null
        // The organisation was closed since the page loaded: the page gives way to the notice.
        if (res.status === 403 && isOrgUnavailable(body)) {
          setCancelling(null)
          setPendingCancel(null)
          setOrgUnavailable({ contact: orgUnavailableContact(body), afterLoad: true })
          return
        }
        failure = { status: res.status, error: typeof body?.error === "string" ? body.error : undefined, reason: body?.reason }
      }
    } catch {
      failure = { network: true }
    }
    setCancelling(null)
    setPendingCancel(null)

    // Too late to cancel online (#946), the page having been loaded earlier: the card switches to
    // the refusal and the contacts to tell, a group named by the refusal that takes focus, so the
    // refusal is read on focus and the contacts follow (no alert talking over it).
    if (failure?.status === 409) {
      const refused = withdrawFailureText(failure, tWithdraw, teamNameOf(data?.organizationName, common.team))
      const reason: SelfCancelReason = failure.reason ?? "deadline"
      setData((d) => d ? { ...d, registrations: d.registrations.map((r) => r.id === reg.id ? { ...r, selfCancel: { allowed: false, reason, refused } } : r) } : d)
      setFocusRequest({ candidates: [byId(closedId(reg.id)), byId(LIST_TITLE_ID)], regionId: cardId(reg.id) })
      return
    }

    if (failure) {
      const message = withdrawFailureText(failure, tWithdraw, teamNameOf(data?.organizationName, common.team))
      // The alert is filled once focus is back on the trigger, so it is not cut off by the move.
      setFocusRequest({
        candidates: [byId(triggerId(reg.editToken)), byId(LIST_TITLE_ID)],
        regionId: cardId(reg.id),
        after: () => announce((text) => setWithdrawError(reg.id, text), message),
      })
      return
    }

    // A date of a series (#1921): its card shows it cancelled at once, then the page reads again.
    const inSeries = (data.series ?? []).find((s) => s.dates.some((date) => date.registration?.id === reg.id))
    setData((d) => d ? { ...d, registrations: d.registrations.filter((r) => r.editToken !== reg.editToken), series: d.series?.map((s) => withDateCancelled(s, reg.id)) } : d)
    // The swap card reads again (#1174): the withdrawn place can no longer be published or swapped.
    setSwapsKey((k) => k + 1)
    // The roster needs a confirmed place (#1068): reloaded once one is withdrawn, through a link
    // still live (the page's own may be the one just cancelled), or gone with the last one.
    const remaining = list.filter((r) => r.editToken !== reg.editToken)
    if (remaining.length === 0) {
      goOnWith(null)
      replaceRoster(null)
    } else {
      const link = reg.editToken === liveToken ? remaining[0].editToken : liveToken
      goOnWith(link)
      // Also when a reload is on its way: asked before this withdrawal, it would bring the card back.
      if (inSeries || reloading.current) reloadPage(undefined, { link })
      else if (reg.status === "active" || link !== liveToken) reloadRoster(link)
    }
    setFocusRequest({
      candidates: [
        next && byId(triggerId(next)),
        prev && byId(triggerId(prev)),
        inSeries ? byId(seriesTitleId(inSeries.id)) : null,
        byId(LIST_TITLE_ID),
        byId(EMPTY_TITLE_ID),
      ].filter((c): c is () => HTMLElement | null => !!c),
      regionId: cardId(reg.id),
    })
    announce(setStatusText, withdrawDoneText(reg.status, reg.shift, tWithdraw))
  }

  /**
   * The withdrawal controls of one registration (#946, #559): its trigger, and the parts shown under
   * it (too late to cancel online, the error, the confirmation). Shared by the registration cards
   * and the dates of a series card (#1921), so a date of a series is cancelled the same way.
   */
  function withdrawControls(reg: RegistrationItem, opts: { ofSeries?: boolean } = {}) {
    const isPending = pendingCancel?.editToken === reg.editToken
    const kind = withdrawKind(reg.status)
    // Two shifts may share a label, and every date of a series does: the day and the hours tell them apart.
    const which = { shift: reg.shift.label, ...withdrawWhen(reg.shift, tWithdraw) }
    const busy = cancelling === reg.editToken
    const withdrawError = withdrawErrors[reg.id]
    const closed = reg.selfCancel?.allowed === false
    const contacts = closed && reg.selfCancel?.reason !== "ended" ? contactsOf(reg) : []
    // Stays mounted while its confirmation is open, and focusable during the request
    // (aria-disabled): focus comes back here when the confirmation closes. Gone once the
    // volunteer can't cancel online any more (#946): the contacts below instead.
    const trigger = closed ? null : (
    <button
      id={triggerId(reg.editToken)}
      type="button"
      onClick={() => openConfirm(reg)}
      aria-label={tWithdraw(`${kind}.name`, which)}
      aria-describedby={reg.selfCancel?.deadline ? `cancel-until-${reg.id}` : undefined}
      aria-expanded={isPending}
      aria-controls={isPending ? `cancel-${reg.id}` : undefined}
      aria-disabled={busy || undefined}
      className="text-xs text-red-700 border border-red-300 rounded-lg px-3 py-1.5 text-left sm:shrink-0 transition-colors hover:text-red-800 hover:bg-red-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
    >
      {tWithdraw(`${kind}.button`)}
    </button>
    )
    // The trigger's description: shown wherever the trigger is.
    const until = !closed && reg.selfCancel?.deadline
      ? <p id={`cancel-until-${reg.id}`} className="text-xs text-gray-700 mt-1">{cancelUntil(new Date(reg.selfCancel.deadline), data!.timeZone ?? APP_TIME_ZONE, tWithdraw)}</p>
      : null
    const panels = (
      <>
    {/* Past the deadline or the start (#946): why, and whom to tell instead. A focus
        target after a refused withdrawal, never a control. */}
    {closed && (
      <div id={closedId(reg.id)} role="group" aria-labelledby={`${closedId(reg.id)}-title`} tabIndex={-1} className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-800 focus:outline-none">
        <p id={`${closedId(reg.id)}-title`} className="font-medium">{reg.selfCancel?.refused ?? tWithdraw(`closed.${reg.selfCancel?.reason ?? "deadline"}`)}</p>
        {contacts.length > 0 && (
          <>
            <p className="mt-1">{tWithdraw("contacts.intro")}</p>
            <ul className="mt-1 space-y-0.5">
              {contacts.map((c) => (
                <li key={c.label}>
                  {tWithdraw.rich("contacts.line", {
                    label: c.label,
                    text: c.text,
                    value: (text) => c.href
                      ? <a href={c.href} className="inline-block py-1 font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{text}</a>
                      : <span className="font-medium">{text}</span>,
                  })}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    )}

    {/* Always mounted, so that its text is voiced when it arrives. Not referenced by the
        trigger's aria-describedby: it would be read a second time with the trigger. */}
    <p id={`withdraw-error-${reg.id}`} role="alert" className={withdrawError ? "mt-2 text-xs text-red-800" : "sr-only"}>
      {withdrawError ?? ""}
    </p>

    {isPending && (
      <div
        id={`cancel-${reg.id}`}
        role="alertdialog"
        aria-labelledby={`cancel-title-${reg.id}`}
        aria-describedby={`cancel-desc-${reg.id}`}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); keep(reg) } }}
        className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2"
      >
        <p id={`cancel-title-${reg.id}`} className="text-sm font-medium text-red-800">{tWithdraw(`${kind}.title`)}</p>
        <p id={`cancel-desc-${reg.id}`} className="text-xs text-red-800">
          {tWithdraw.rich(opts.ofSeries ? `${kind}.textOnDay` : `${kind}.text`, { ...which, strong: (name) => <strong lang={ownLang}>{name}</strong> })}
        </p>
        <WithdrawMessageField id={`cancel-message-${reg.id}`} value={withdrawMessage} onChange={setWithdrawMessage} disabled={busy} />
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => withdraw(reg)}
            aria-disabled={busy || undefined}
            aria-busy={busy || undefined}
            className="flex-1 bg-red-700 text-white rounded-lg py-1.5 text-xs font-medium hover:bg-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            {tWithdraw(`${kind}.confirm`)}
          </button>
          <button
            id={`cancel-keep-${reg.id}`}
            type="button"
            onClick={() => keep(reg)}
            aria-disabled={busy || undefined}
            className="flex-1 border border-gray-200 text-gray-700 rounded-lg py-1.5 text-xs font-medium hover:bg-gray-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {tWithdraw("keep")}
          </button>
        </div>
        {/* Visible only: opacity alone must not carry the busy state (DESIGN.md), and the
            result is announced once by the page status, so this is not a live region. */}
        {busy && <p className="text-xs text-red-800">{tWithdraw("sending")}</p>}
      </div>
    )}
      </>
    )
    return { trigger, until, panels }
  }

  if (loading) return <div role="status" className="flex items-center justify-center min-h-screen text-gray-500">{t("loading")}</div>

  if (orgUnavailable) return <OrgUnavailableNotice audience="volunteer" contact={orgUnavailable.contact} copy={orgUnavailableCopy("volunteer", tUnavailable)} focusHeading={orgUnavailable.afterLoad} />

  if (error || !data) return <LinkNotWorking token={token} refusal={error} loadFailed={loadFailed} stoppable={stoppable} />

  // « Avant ta mission » (#560): the next confirmed shift not over yet, read on the visitor's clock.
  const next = nextConfirmedRegistration(data.registrations, new Date(), data.timeZone ?? APP_TIME_ZONE)
  const calendar = calendarCard(data.registrations, data.calendarFeed, `/api/public/registrations/${encodeURIComponent(liveToken)}/calendar`)

  const word = registrantWordOf(data.registrantWord)
  // The status region is the provider's first child in both views below, so React keeps the same
  // node when the last withdrawal switches to the empty view, and the result is still voiced.
  const status = <p id="withdraw-status" role="status" className="sr-only">{statusText}</p>

  // Links to the event (#988): « S'inscrire à d'autres créneaux » while a sign-up is possible; the
  // link at the bottom then goes away (same page), else it names where it goes.
  const links = { signUpUrl: data.signUpUrl, eventPageUrl: data.eventPageUrl, orgHomeUrl: data.orgHomeUrl }
  const back = bottomLink(links)

  if (data.registrations.length === 0 && !(data.series ?? []).length) {
    const empty = emptyPageLink(links)
    return (
      <TeamNameProvider value={teamNameOf(data.organizationName, common.team)}><RegistrantWordProvider value={word}>
        {status}
        <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-8 text-center">
            <span aria-hidden="true" className="text-4xl block mb-4">✓</span>
            <h1 id={EMPTY_TITLE_ID} tabIndex={-1} className="text-lg font-bold text-gray-900 mb-2 focus:outline-none">{t("allCancelled")}</h1>
            {/* The sign-up page while a sign-up is possible (#988), else the event page or the organisation's home. */}
            <Link href={empty.href} className="mt-4 inline-block text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t(`go.${empty.to}`)}</Link>
          </div>
        </main>
      </RegistrantWordProvider></TeamNameProvider>
    )
  }

  return (
    <TeamNameProvider value={teamNameOf(data.organizationName, common.team)}><RegistrantWordProvider value={word}>
    {status}
    <main className="flex-1 bg-gray-50 px-4 py-10 wrap-anywhere">
      <div className="max-w-md mx-auto space-y-4">
        <div>
          <h1 id={LIST_TITLE_ID} tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
          <p lang={ownLang} className="text-sm text-gray-600 mt-1">{data.event.title}</p>
          <p className="text-sm text-gray-500">
            {data.volunteer.firstName} {data.volunteer.lastName} · {data.volunteer.email}
          </p>
          <p className="text-sm text-gray-700">{t.rich("guide", { link: (chunks) => <DocMoreLink href={docHref(SECTION_DOC_LINKS.benevole.personalPage)}>{chunks}</DocMoreLink>, hidden: srOnly })}</p>
        </div>

        {/* Voiced by the status region above; shown here for everyone else (#1921). */}
        {arrivalNote && <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-gray-900">{arrivalNote}</p>}

        {next && (
          <MissionBriefCard shift={next.shift} event={data.event} eventTitle={data.event.title} contactEmail={data.contactEmail ?? null} />
        )}

        {/* « Mon calendrier » (#961): the subscription that updates itself, and the one-off file (#480). */}
        {calendar && <CalendarSubscribeCard {...calendar} />}

        {/* The caveat of the one-shift calendar links (the card above only shows with several shifts). */}
        <p id="calendar-hint-shift" className="sr-only">{t("calendarHint")}</p>

        <MyWorkloadCard facts={data.workloadFacts ?? []} contactEmail={data.contactEmail ?? null} />
        <MyWorkloadLimits token={liveToken} />

        <section aria-labelledby="shifts-title" className="space-y-3">
          <h2 id="shifts-title" className="text-sm font-semibold text-gray-900">{t("shifts")}</h2>
          <p className="text-sm text-gray-700">{t.rich("shiftsGuide", { link: (chunks) => <DocMoreLink href={docHref(SECTION_DOC_LINKS.benevole.cancelShift)}>{chunks}</DocMoreLink>, hidden: srOnly })}</p>
          {/* Series of dates (#1921): one card each, in place of their dates' cards. */}
          {(data.series ?? []).map((s) => (
            <MySeriesCard
              key={s.id}
              token={liveToken}
              series={s}
              open={seriesOpen[s.id] ?? { ahead: false, past: false }}
              onToggle={(part, isOpen) => setSeriesOpen((o) => ({ ...o, [s.id]: { ...(o[s.id] ?? { ahead: false, past: false }), [part]: isOpen } }))}
              rowId={cardId}
              controlsFor={(regId) => {
                const reg = data.registrations.find((r) => r.id === regId)
                return reg ? withdrawControls(reg, { ofSeries: true }) : null
              }}
              contactsFor={(regId) => {
                const reg = data.registrations.find((r) => r.id === regId)
                return reg ? contactsOf(reg) : []
              }}
              stopOnly={data.registrations.length === 0}
              stopOpen={stopOpenFor === s.id}
              isOutsideVolunteering={(regId) => data.registrations.find((r) => r.id === regId)?.outsideVolunteering ?? false}
              seriesOf={(regId) => data.registrations.find((r) => r.id === regId)?.seriesId ?? null}
              onStopOpen={() => {
                setStopOpenFor(s.id)
                setFocusRequest({ candidates: [byId(seriesStopKeepId(s.id)), byId(seriesStopTriggerId(s.id))], regionId: seriesStopTriggerId(s.id) })
              }}
              onStopKeep={() => {
                setStopOpenFor(null)
                setFocusRequest({ candidates: [byId(seriesStopTriggerId(s.id)), byId(LIST_TITLE_ID)], regionId: `series-stop-panel-${s.id}` })
              }}
              onStopClose={() => setStopOpenFor(null)}
              onStopped={(result) => seriesStopped(s.id, result)}
            />
          ))}
          {registrationsOutsideSeries(data.registrations, data.series ?? []).map((reg) => {
            // Shift dates are calendar days at midnight UTC: read them in UTC, whatever the visitor's zone.
            const date = dateText(new Date(reg.shift.date), currentLocale(), {
              timeZone: "UTC", weekday: "long", day: "numeric", month: "long",
            })
            const state = waitlistStateText(reg, tState)
            const controls = withdrawControls(reg)
            // The next date of a repeated slot (#1921): offered as a series, once per slot.
            const offer = (data.seriesOffers ?? []).find((o) => o.registrationId === reg.id)
            const offerOpen = offerOpenFor === reg.id
            return (
              <div key={reg.id} id={cardId(reg.id)} className="bg-white rounded-xl border border-gray-200 p-4">
                {/* Stacked below sm: at 320 px a button beside the text would crush it. */}
                <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="sm:flex-1 min-w-0">
                    <p className="font-medium text-gray-900 text-sm">
                      {ownLang ? <span lang={ownLang}>{reg.shift.label}</span> : reg.shift.label}
                      {state && <span className="ml-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{state}</span>}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">{date} · {fmtRange(reg.shift.startTime, reg.shift.endTime)}</p>
                    {reg.outsideVolunteering && <p className="text-xs text-gray-700 mt-1">{tState("outsideVolunteering")}</p>}
                    {reg.status === "offered" && (
                      <p className="text-xs text-amber-900 mt-1">
                        {offerDeadlineText(reg.waitingExpiresAt, data.timeZone ?? APP_TIME_ZONE, tState)}{" "}
                        <Link href={`/waitlist/${encodeURIComponent(reg.editToken)}/confirm`} aria-label={t("takePlaceNamed", { shift: reg.shift.label })} className="font-medium underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900">{t("takePlace")}</Link>
                      </p>
                    )}
                    {/* An earlier deadline still ahead (#946): said under a confirmed shift. */}
                    {controls.until}
                    {reg.status === "requested" && (
                      <p className="text-xs text-amber-900 mt-1">{t("requested")}</p>
                    )}
                    {/* The next shift's practical info is in « Avant ta mission »: not twice. */}
                    {reg.id === next?.id
                      ? <p className="mt-2 text-xs text-gray-700">{tBrief.rich("see", { link: (chunks) => <a href={`#${MISSION_BRIEF_ID}`} className="text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{chunks}</a> })}</p>
                      : <ShiftInfoList info={reg.shift} className="mt-2 text-xs text-gray-700" />}
                    {reg.status === "active" && (
                      <a
                        href={`/api/public/registrations/${encodeURIComponent(liveToken)}/calendar?registration=${encodeURIComponent(reg.id)}`}
                        download
                        aria-describedby="calendar-hint-shift"
                        className="mt-1 py-1 inline-block text-xs font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                      >
                        {t.rich("calendar", { shift: reg.shift.label, day: date, file: (chunks) => <span aria-hidden="true">{chunks}</span>, hidden: srOnly })}
                      </a>
                    )}
                    {offer && (
                      <button
                        id={offerTriggerId(reg.id)}
                        type="button"
                        onClick={() => (offerOpen ? closeOffer(reg.id) : openOffer(reg.id))}
                        aria-expanded={offerOpen}
                        aria-controls={offerOpen ? seriesPanelId(reg.id) : undefined}
                        className="mt-2 block text-xs font-medium text-blue-700 border border-blue-300 rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                      >
                        {seriesActionText(offer.pattern, tSeries, rhythm)}<span className="sr-only"> {seriesSlotText(offer, tSeries)}</span>
                      </button>
                    )}
                  </div>
                  {controls.trigger}
                </div>

                {controls.panels}

                {offer && offerOpen && (
                  <SeriesOfferPanel
                    token={liveToken}
                    offer={offer}
                    arrival={arrivalFor === reg.id}
                    focusOnMount={arrivalFor === reg.id ? arrivalFocus : true}
                    onClose={() => closeOffer(reg.id)}
                    onCreated={(created) => seriesCreated(reg.id, created)}
                  />
                )}
              </div>
            )
          })}
          {/* More shifts (#988): in the list's section, after the cards; outside them, so the focus
              return of a withdrawal never lands on it. */}
          {data.signUpUrl && (
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="text-sm text-gray-700">{t("more")}</p>
              <Link href={data.signUpUrl} className="mt-1 inline-block text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("go.signUp")}</Link>
            </div>
          )}
        </section>

        {/* Tasks of the shifts (#1928): renders nothing while no poste of the person has some. */}
        <MyShiftTaskLists url={requireTokenPath("/api/public/registrations", liveToken, "/tasks")} timeZone={data.timeZone ?? APP_TIME_ZONE} refreshKey={swapsKey} />

        {/* « Je peux dépanner » (#1927): renders nothing while the event doesn't offer it. */}
        <ReplacementPoolCard token={liveToken} />

        {/* Notes between teams (#1928): renders nothing while the event has them off. */}
        <TeamNotesCard token={liveToken} timeZone={data.timeZone ?? APP_TIME_ZONE} refreshKey={swapsKey} />

        {/* Shift swaps (#1174): renders nothing while the event has none and the person no request. */}
        <ShiftSwapsCard token={liveToken} timeZone={data.timeZone ?? APP_TIME_ZONE} onShiftsChanged={() => reloadPage()} refreshKey={swapsKey} />

        {/* Who else is signed up (#1068): only when the event has the roster on. */}
        {roster?.available && <ShiftRosterCard token={liveToken} data={roster} eventPageUrl={data.eventPageUrl} beginChange={() => {
          // Taken when the change is sent: an answer arriving after a withdrawal or a reload
          // replaced the roster is dropped, like an older GET.
          const n = rosterSeq.current
          return (next: RosterData) => {
            if (n !== rosterSeq.current) return
            // Turned off or over since the page loaded: the card goes, say so and keep the focus on the page.
            if (!next.available) {
              setFocusRequest({ candidates: [byId(LIST_TITLE_ID)], regionId: "roster-title-region" })
              announce(setStatusText, t("rosterGone"))
            }
            replaceRoster(next)
          }
        }} />}

        {/* The answers to the event's questions (#984), under the registrations: editable while
            the volunteer can still withdraw online. */}
        <MyAnswersCard rows={data.answers ?? []} kept={data.keptAnswers ?? []} edit={data.answersEdit} token={liveToken} contactEmail={data.contactEmail ?? null} eventTitle={data.event.title} />

        <PersonalLinkPanel
          token={liveToken}
          linkEmailedAt={data.linkEmailedAt ?? null}
          timeZone={data.timeZone ?? APP_TIME_ZONE}
          contactEmail={data.contactEmail ?? null}
          eventTitle={data.event.title}
        />

        {/* One link for every event of the organisation (#1429): emailed, never shown here. */}
        <AllRegistrationsLinkCard token={liveToken} />

        {data.registrations.some((r) => r.status !== "active") && (
          <section aria-labelledby="waitlist-how" className="bg-amber-50 border border-amber-100 rounded-xl p-4 text-sm text-amber-900">
            <h2 id="waitlist-how" className="font-medium mb-2">{t("waitlist")}</h2>
            <ol className="list-decimal pl-5 space-y-1">
              {WAITLIST_STEPS.map((step) => <li key={step}>{tStep(step, { hours: String(WAITLIST_OFFER_HOURS) })}</li>)}
            </ol>
          </section>
        )}

        {data.confirmationHtml && (() => {
          const html = data.confirmationHtml
          return (
            <div>
              <h2 className="text-xs font-semibold text-gray-600 mb-2">{t("practical")}</h2>
              <div
                lang={ownLang}
                className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-sm text-blue-900"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
          )
        })()}

        <AvailabilityForm token={liveToken} initialPeriods={data.volunteer.availabilityPeriods ?? []} initialNote={data.volunteer.availabilityNote ?? null} />

        {/* Before the way out (the back link ends the page): the push button, or on an iPhone or
            iPad in a tab the steps to add the page to the Home Screen (#593), full width. */}
        <PushSubscribeButton editToken={liveToken} installHint texts={push} />

        {back && (
          <div className="pt-2">
            <Link href={back.href} className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t(`go.${back.to}`)}</Link>
          </div>
        )}
      </div>
    </main>
    {/* After </main>: a footer inside main loses its contentinfo role. */}
    <div className="px-4"><OrgPageFooter texts={footer} /></div>
    </RegistrantWordProvider></TeamNameProvider>
  )
}
