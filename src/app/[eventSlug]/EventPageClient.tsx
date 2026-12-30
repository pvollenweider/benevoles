"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { TeamNameProvider } from "@/components/public/TeamNameContext"
import { RegistrantWordProvider } from "@/components/public/RegistrantWordContext"
import { registrantWordOf } from "@/lib/registrant-word"
import { teamNameOf } from "@/lib/team-name"
import { hasShortShift, shiftDetailsById } from "@/lib/shift-details"
import type { PublicSector } from "@/lib/sectors"
import { useLocale, useMessages, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useMemo } from "react"
import { registrationState } from "@/lib/registration-window"
import { eventAccent } from "@/lib/event-accent"
import type { OrgLogo } from "@/lib/org-logo"
import OrgLogoImage from "@/components/OrgLogoImage"
import { coordinatesOf, osmLink } from "@/lib/map-link"
import { describeSignupFailure, type Failure } from "@/lib/form-errors"
import { SIGNUP_COMMENT_MAX, SIGNUP_PHONE_MAX } from "@/lib/signup-limits"
import SignupRecap from "@/components/public/SignupRecap"
import { MonthPicker } from "@/components/public/MonthPicker"
import { blocksWorkload, recapWorkloadNotices, workloadNeedsBirthDate, type WorkloadMode } from "@/lib/workload-view"
import { allowedOverlapNotices, isWaitlistShift, recapShifts } from "@/lib/signup-recap"
import ShiftRow from "@/components/public/ShiftRow"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { formatCalendarDay } from "@/lib/utils"
import {
  CONSENT_PRIVACY_HREF,
  EMPTY_SIGNUP_FORM,
  conflictingShiftIds as computeConflictingShiftIds,
  hasAvailableShift as anyShiftAvailable,
  isShiftSelectable,
  splitSessionSelection,
  overlappingTakenLabel,
  prefillContact,
  proposedShiftState,
  shiftsByDay as groupShiftsByDay,
  signupAnswerConditionProblems,
  toMyRegistrations,
  signupProblemField,
  validateSignup,
  birthDateToSend,
  sessionTokenAfterWithdrawal,
  type MyRegistration,
  type SignupForm,
  type SignupTextField,
  withSignupFieldFlag,
} from "@/lib/public-signup"
import { roleLimitBreaches, roleLimits } from "@/lib/role-limit"
import { spokenShift } from "@/lib/spoken-time"
import { announce } from "@/lib/announce"
import { forgetRememberedContact, loadRememberedContact, saveRememberedContact } from "@/lib/remembered-contact"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { withdrawDoneText, withdrawFailureText, type WithdrawFailure } from "@/lib/withdraw-texts"
import ModalShell from "@/components/admin/ModalShell"
import WithdrawDialog from "@/components/public/WithdrawDialog"
import DeclineInvite from "@/components/public/DeclineInvite"
import SignupQuestions, { type Answers } from "@/components/public/SignupQuestions"
import { checkAnswers, visibleQuestions, type Question } from "@/lib/event-questions"
import { askedQuestions } from "@/lib/question-scope"
import type { SignupRefusalReason } from "@/lib/signup-refusal"
import { answerConditionText, answerProblemText, nativeInvalidText, refusalSentences, signupProblemText } from "@/lib/signup-error-texts"
import DayTimeline from "@/components/DayTimeline"
import ShiftDayList from "@/components/ShiftDayList"
import { useHydrated } from "@/lib/use-hydrated"
import HydrationNotice from "@/components/HydrationNotice"
import { hydrationNoticeId } from "@/lib/hydration-notice"
import { groupDaysByMonth, isLongEvent, usesMonthView, visibleDays } from "@/lib/long-event"
import { readShiftView, readShiftViewHintPlayed, saveShiftView, saveShiftViewHintPlayed, shiftViewButtonLook, shiftViewSetting, shownShiftView, showsRotateHint, wideShiftViewQuery, type ShiftView, type ShiftViewButtonLook, type ShiftViewSetting } from "@/lib/shift-view"
import { chartMinWidth, daySpan, friseFromWidth, friseReadableWidth, type FriseDay } from "@/lib/frise-geometry"
import { useMediaQuery } from "@/lib/use-media-query"
import { heldKinds } from "@/lib/public-timeline"
import PublicFooter, { type FooterSite } from "@/components/PublicFooter"
import SkipLink, { MAIN_CONTENT_ID } from "@/components/admin/SkipLink"
import { isVolunteerConventionAsked, resolveCharterText } from "@/lib/volunteer-charter"
import {
  ROSTER_NOTICE_VERSION, ROSTER_QUERY_PARAM, eventPageRosterViewer, signupRosterBox, type RosterVisibility, type ShiftRosterEntry,
} from "@/lib/shift-roster"
import {
  rosterDisplayName, ROSTER_DOC_LINKS,
} from "@/lib/shift-roster-text"
import RosterVisibilityChoice from "@/components/public/RosterVisibilityChoice"
import Switch from "@/components/public/Switch"
import DocMoreLink from "@/components/DocMoreLink"
import type { EventKind } from "@/lib/event-kind"
import { SECTION_DOC_LINKS, docHref, signUpGuide } from "@/lib/help-links"
import LinkRequestForm from "@/components/LinkRequestForm"
import { PERSONAL_LINK_DOC_LINKS, showsLostLinkEntry } from "@/lib/personal-link"
import { readStored, removeStored, writeStored } from "@/lib/device-storage"
import { tokenOrNull, tokenPath } from "@/lib/token-path"
import { takeReturnToSchedule } from "@/lib/embed"
import { successPath } from "@/lib/registration-success"
import EmbedFrame from "@/components/public/EmbedFrame"
import { attributionCode, shiftsForGroup, type GroupFilter } from "@/lib/group-links"
import type { ShiftShareView } from "@/lib/shift-share-links"
import RequiredMark from "@/components/RequiredMark"
import { startingAnswers, type MyAnswerRow } from "@/lib/my-answers"
import type { SignupUpdates } from "@/lib/signup-updates"
import { birthDateText } from "@/lib/signup-form-texts"
import { groupNoticeText, noShiftText, rollingWindowText, windowClosedText as closedText, windowUntilText as untilText } from "@/lib/event-page-texts"
import { signupSeriesChoices, type PublicSeriesOffer } from "@/lib/public-series-offer"
import type { SignupSeriesOutcome } from "@/lib/registration-series-copy"
import SignupSeriesOption from "@/components/public/SignupSeriesOption"


type Shift = {
  id: string
  roleName: string
  label: string
  description: string | null
  date: string
  startTime: string
  endTime: string
  capacity: number
  registered: number
  spotsLeft: number
  status: string
  locationDetails: string | null
  instructions?: string | null
  latitude?: number | null
  longitude?: number | null
  displayOrder: number
  waitlistEnabled: boolean
  requiresApproval?: boolean
  minAge: number | null
  colorKey: string | null
  /** Shifts per volunteer for this role (#466). */
  maxPerVolunteer?: number | null
  /** Reserved to some members (#470); which tags is never sent to the page. */
  reserved?: boolean
  /** Reserved to an answer (#962): a readable mention, checked at validation. */
  reservedAnswer?: { questionId: string; questionLabel: string; answers: string[] } | null
  /** « Venir chaque mardi » (#1921): offered when the shift's rule has an open date after it. */
  series?: PublicSeriesOffer | null
  /** Its role may overlap another shift (#986): never shown as a conflict. */
  overlapAllowed?: boolean
  /** Its sector (#1469), only when the event groups its shifts by sector; else null or absent. */
  sectorId?: string | null
}

type Show = { name: string; date: string; startTime: string; endTime: string }

export type EventData = {
  /** Custom sign-up questions (#483). */
  questions?: Question[]
  id: string
  slug: string
  title: string
  organizationName: string
  /** The organization's logo (#300), shown next to its name in the header. */
  organizationLogo?: OrgLogo | null
  description: string | null
  location: string | null
  latitude?: number | null
  longitude?: number | null
  startDate: string
  endDate: string
  publicInstructions: string | null
  confirmationMessage: string | null
  requirePhone: boolean
  /** Shift roster (#1068): the form offers the optional « show my name » box. */
  shiftRosterEnabled?: boolean
  registrationsOpen: boolean
  registrationOpensAt: string | null
  registrationClosesAt: string | null
  /** Rolling window (#1922): how far ahead shifts open, the first date held back; null without one. */
  rollingWindow?: { weeks: number; hiddenFrom: string | null } | null
  timeZone: string
  /** Workload (#465 warnings, or the #1171 protection limits); absent from an older payload = warnings. */
  workload?: WorkloadMode
  accentColorKey: string | null
  /** Default view of the shifts (part A): "auto", "frise" or "liste"; absent = "auto". */
  publicShiftView?: ShiftViewSetting
  /** The event allows overlapping shifts (#1467): warn, never refuse. */
  overlapsAllowed?: boolean
  /** Public sign-ups wait for the address's confirmation by email (#1253). */
  requireEmailConfirmation?: boolean
  showSchedule: Show[]
  volunteerCharter: string | null
  /** The organisation's word for the people who sign up (#1919). */
  registrantWord?: string
  /** With volunteerCharter, picks the exact text the sign-up route hashes (#569). */
  hasOrgInsurance: boolean
  /** Whether the sign-up asks for the convention at all (#1468); absent = asked. */
  volunteerConventionEnabled?: boolean
  shifts: Shift[]
  /** The sectors the page groups the shifts by (#1469), in order; empty or absent = no grouping. */
  sectors?: PublicSector[]
  pages: { slug: string; title: string }[]
  /** Only in the admin preview (#370). */
  publicStatus?: string
}

type PreviewResult = { subject: string; html: string; confirmationMessage: string | null; waitlistedShiftIds: string[] }

/**
 * `preview` (#370): the admin's « Prévisualiser comme un bénévole ». Reads the event through the
 * admin API (drafts included), keeps no local session, ignores invitation links, and shows the
 * confirmation and email a volunteer would get instead of registering.
 *
 * `initialEvent` (#773): the public page's data, read by the server page as the public API sends
 * it. The page is then server-rendered with its schedule; without it (the preview), the event is
 * fetched after mounting.
 *
 * `groupFilter` (#947): the share link per group the page was opened with (`?groupe=`), resolved by
 * the server. A filtered page shows only the link's roles, says so, and lets the visitor see every
 * role; the sign-up is counted for the link either way.
 *
 * `shiftShare` (#1386): the share link for one shift the page was opened with (`?partage=<code>`),
 * resolved by the server with the same rule as the sign-up route. A bookable link shows only that
 * shift, with a short line; a shift that is full, started or closed falls back to the whole event
 * with a notice; a closed window keeps the event's usual message.
 *
 * `embed` (#948): the sign-up in the association's own website, inside an iframe (`?embed=1`). The
 * organisation's branding and the whole flow stay; the « Retour » link and the site footer go,
 * what leaves the flow (event pages, personal page, legal pages) opens in a new tab, the
 * « Continuer » bar is not fixed (a resized frame is as tall as its content) and the page's height
 * is posted to the site around it (EmbedFrame).
 */
export default function EventPageClient({ orgSlug, eventSlug, preview, initialEvent, privacyHref = CONSENT_PRIVACY_HREF, groupFilter = { kind: "none" }, shiftShare = { kind: "none" }, embed = false, footerSite, kind = "benevolat" }: {
  /** The kind of the event (#2049): its guide on signing up. */
  kind?: EventKind
  /** The consent's privacy link, from the server (#760: the operator page on another instance). */
  privacyHref?: string
  orgSlug: string
  eventSlug: string
  /** `helpLink` (#1096): the preview page's « Aide : … », shown in the preview banner. */
  preview?: { eventId: string; adminEventUrl: string; helpLink?: React.ReactNode }
  initialEvent?: EventData
  groupFilter?: GroupFilter
  shiftShare?: ShiftShareView
  embed?: boolean
  /** The footer's links to the site's pages and its name, from the server (src/lib/urls.ts, `orgPageFooterSite`). */
  footerSite?: FooterSite
}) {
  const t = useTranslations("eventPage")
  const locale = useLocale()
  const tSchedule = useTranslations("eventSchedule")
  const tForm = useTranslations("signupForm")
  const tFields = useTranslations("signupFields")
  const tErrors = useTranslations("signupErrors")
  const tWorkload = useTranslations("workload")
  const tWithdraw = useTranslations("withdrawal")
  const optional = (text: React.ReactNode) => <span className="text-gray-500 font-normal">{text}</span>
  const footerTexts = useMessages().footer
  const notStarted = { lead: t("notStarted.lead"), text: t("notStarted.text"), guide: t("notStarted.guide") }
  const hidden = (text: React.ReactNode) => <span className="sr-only">{text}</span>
  const previewEventId = preview?.eventId ?? null
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null)
  const router = useRouter()
  const searchParams = useSearchParams()
  // Only a value shaped like a token counts as an invitation: anything else is as if there were none.
  const inviteToken = tokenOrNull(searchParams.get("token"))
  // « Je prends ce créneau » from an organizer's email (#869): the proposed shift, offered in one click.
  const proposedShiftId = searchParams.get("creneau")
  const proposalTextRef = useRef<HTMLParagraphElement>(null)
  // The email's second link (#558): opens the decline confirmation step right away.
  const autoOpenDecline = searchParams.get("decline") === "1"

  type MyReg = MyRegistration

  const [event, setEvent] = useState<EventData | null>(initialEvent ?? null)
  // From the server's props first: a refresh of the page brings a changed word, not a new state.
  const word = registrantWordOf(initialEvent?.registrantWord ?? event?.registrantWord)
  // One decision for the whole page (#1468): render the box and the modal, require them at
  // validation, and know whether a stale refusal can point at a box at all.
  const conventionAsked = isVolunteerConventionAsked(event?.volunteerConventionEnabled)
  const [loading, setLoading] = useState(!initialEvent)
  const serverRendered = !!initialEvent
  const [selectedShifts, setSelectedShifts] = useState<Set<string>>(new Set())
  const [limitNotice, setLimitNotice] = useState("")
  const [answers, setAnswers] = useState<Answers>({})
  const [questionErrors, setQuestionErrors] = useState<Map<string, string>>(new Map())
  // #962: a selected shift the answers do not open, said on its row too.
  const [answerShiftErrors, setAnswerShiftErrors] = useState<Map<string, string>>(new Map())
  // Reserved roles (#470) the visitor's invitation opens; none without an invitation.
  const [allowedReserved, setAllowedReserved] = useState<Set<string>>(new Set())
  // Whether this invitation already answered « pas disponible » (#558), from the member-invite GET.
  const [declined, setDeclined] = useState(false)
  // The day of the refused shift: the visible note sits under that day's schedule, where the click was.
  const [limitNoticeDay, setLimitNoticeDay] = useState<string | null>(null)
  const [myRegistrations, setMyRegistrations] = useState<MyReg[]>([])
  // The personal link of this device's session on the event (#1013): sent with a sign-up for more
  // shifts, so what the volunteer changes in the form (name, phone, answers) is saved.
  const [sessionToken, setSessionToken] = useState<string | null>(null)
  // The withdrawal confirmation of a held shift (#584), its request and its failure.
  const [pendingCancel, setPendingCancel] = useState<{ token: string; shiftId: string; label: string; status: string; when: { date: string; startTime: string; endTime: string } } | null>(null)
  const [withdrawing, setWithdrawing] = useState(false)
  const withdrawingRef = useRef(false)
  const [withdrawError, setWithdrawError] = useState<string | null>(null)
  // The optional « Un mot pour … ? » (#559), reset whenever a new confirmation opens.
  const [withdrawMessage, setWithdrawMessage] = useState("")
  const withdrawConfirmRef = useRef<HTMLButtonElement>(null)
  const withdrawKeepRef = useRef<HTMLButtonElement>(null)
  // Where the withdrawal was asked from: the ✕, its list and its place there, for the focus after.
  const withdrawFrom = useRef<{ trigger: HTMLButtonElement; list: Element | null; index: number } | null>(null)
  // Result of an action outside the sign-up steps (a withdrawal), voiced once.
  const [actionNotice, setActionNotice] = useState("")
  const [step, setStep] = useState<"select" | "form">("select")
  // « Voir tous les postes » (#947): the visitor lifts the group link's filter, and can put it back.
  const [showAllRoles, setShowAllRoles] = useState(false)
  const [groupNote, setGroupNote] = useState("")
  // « Frise » or « Liste » (#808, part B): the visitor's choice kept on the device and read once
  // hydrated (the admin preview never reads storage); with none, the event's setting, else the
  // width from which the timeline stays readable. A long event shows the list on every width.
  // Before the width is known, « auto » renders both and a page-level media query shows one.
  const hydrated = useHydrated()
  const [chosenShiftView, setChosenShiftView] = useState<ShiftView | null>(null)
  // The screen's default stops following the width (a phone turned sideways, a page zoomed past
  // the breakpoint) once a shift is focused or picked: it must not vanish under the visitor's
  // finger or keyboard focus. Picked counts too: Safari on iOS does not focus a tapped button.
  const [keptShiftView, setKeptShiftView] = useState<ShiftView | null>(null)
  // The event's days as the width rule sees them: every shift, grouped by date, plus the show
  // bands of that day (their span counts, exactly as the chart draws it).
  const friseDays = useMemo<FriseDay[]>(() => {
    const byDay = new Map<string, FriseDay>()
    const dayOf = (key: string) => {
      let day = byDay.get(key)
      if (!day) { day = { shifts: [], shows: [] }; byDay.set(key, day) }
      return day
    }
    for (const shift of event?.shifts ?? []) dayOf(shift.date.slice(0, 10)).shifts.push(shift)
    for (const show of event?.showSchedule ?? []) (dayOf(show.date).shows ??= []).push(show)
    return [...byDay.values()]
  }, [event?.shifts, event?.showSchedule])
  // `friseFromWidth`: 0 = always, null = never, else the viewport from which the timeline is the
  // default, capped at 640 px (never later than the old `sm` breakpoint).
  const fromWidth = useMemo(() => (event
    ? friseFromWidth({
        setting: shiftViewSetting(event.publicShiftView),
        long: isLongEvent(event.startDate, event.endDate),
        readableWidth: friseReadableWidth(friseDays),
      })
    : null), [event, friseDays])
  const wideScreen = useMediaQuery(wideShiftViewQuery(fromWidth ?? 0))
  const savedShiftView = hydrated && !preview ? readShiftView() : null
  const keepShiftView = () => { if (shiftView !== "auto" && !keptShiftView) setKeptShiftView(shiftView) }
  const shiftView = shownShiftView(chosenShiftView ?? keptShiftView, savedShiftView, wideScreen, fromWidth)
  const chooseShiftView = (view: ShiftView) => {
    setChosenShiftView(view)
    // A choice ends the hint for good: the class never stays on the button once a view is chosen.
    setHintActive(false)
    if (!preview) saveShiftView(view)
  }
  // The one-time hint on « Frise » (part C): only while the list is shown, with no choice made and
  // only once on this device. Decoration only: it changes no text and is never announced.
  const [hintActive, setHintActive] = useState(false)
  useEffect(() => {
    if (!hydrated || preview || embed || shiftView !== "liste") return
    if (chosenShiftView || savedShiftView || readShiftViewHintPlayed()) return
    // Nothing plays under reduced motion: no animation, and no flag written either.
    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    // One frame later: a decoration, never a render-time side effect. The flag is written once the
    // hint really starts, not before the frame that starts it.
    const start = requestAnimationFrame(() => {
      setHintActive(true)
      saveShiftViewHintPlayed()
    })
    // Finite even if the animation ends differently: a fixed count and a total under 5 s.
    const stop = setTimeout(() => setHintActive(false), 3600)
    // Always clear on cleanup: the class can never stay on the button.
    return () => {
      cancelAnimationFrame(start)
      clearTimeout(stop)
      setHintActive(false)
    }
  }, [hydrated, preview, embed, shiftView, chosenShiftView, savedShiftView])
  // « Tourne le téléphone… » (part D): a touch device held upright whose screen could show the
  // timeline. Its line is reserved from the server HTML on, so the list does not jump down a line
  // once hydration shows it.
  const coarsePointer = useMediaQuery("(pointer: coarse)")
  const portrait = useMediaQuery("(orientation: portrait)")
  const screenLongSide = useScreenLongSide()
  const rotateHint = showsRotateHint({
    view: shiftView,
    chosen: chosenShiftView,
    saved: savedShiftView,
    kept: keptShiftView,
    from: fromWidth,
    coarsePointer,
    portrait,
    screenLongSide,
  })
  // Measured once the timeline column exists: a sentence that says the chart scrolls would be
  // false on a wide screen where it fits.
  const [timelineColumnRef, timelineColumnWidth] = useElementWidth<HTMLDivElement>(!!event)

  // Long events (#866): one month at a time, chosen by the visitor; null = the first month shown.
  const [chosenMonth, setChosenMonth] = useState<string | null>(null)
  // Said once the month is changed: the dates below the buttons are swapped silently otherwise.
  const [monthNote, setMonthNote] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A structured failure of the sign-up itself (#375): kind, what to do, whether to retry.
  const [failure, setFailure] = useState<Failure | null>(null)
  const failureRef = useRef<HTMLDivElement>(null)
  // Focused once it is on the page: after a request, the next frame may come before React shows it.
  const focusFailure = useRef(false)
  useEffect(() => {
    if (!failure || !focusFailure.current) return
    focusFailure.current = false
    failureRef.current?.focus()
  }, [failure])
  // « Quitter la session » removes itself: the focus lands on the title instead of the body.
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [charterAccepted, setCharterAccepted] = useState(false)
  // The shift roster's « Visibilité » (#1068): nothing chosen beforehand, an answer is required.
  const [rosterVisibility, setRosterVisibility] = useState<RosterVisibility | null>(null)
  // « Venir chaque mardi » (#1921): the rule and slot keys ticked, unticked by default.
  const [seriesChecked, setSeriesChecked] = useState<Set<string>>(new Set())
  // « Voir qui est inscrit » (#1068): off on load (on with `?inscrits=1`, a display preference
  // only), its data by shift once loaded, its messages (status and alert, mounted from the start).
  const [rosterOn, setRosterOn] = useState(searchParams.get(ROSTER_QUERY_PARAM) === "1")
  // The last answer, for the link and the visitor's shifts it was read with (see rosterKey).
  const [rosterResult, setRosterResult] = useState<{ key: string; shifts: Map<string, ShiftRosterEntry> | null } | null>(null)
  // Which message, worded when shown: the effect that reads the roster does not depend on the texts.
  const [rosterStatus, setRosterStatus] = useState<"" | "loaded">("")
  const [rosterFailure, setRosterFailure] = useState<"" | "failed" | "unavailable">("")
  // Only a press of the switch is announced: on at load (`?inscrits=1`), the page's title is read first.
  const rosterPressed = useRef(false)
  // Which consent checkbox the last refusal was about (#569): marked invalid and focused.
  const [invalidCheckbox, setInvalidCheckbox] = useState<"charter" | "consent" | null>(null)
  const [showCharter, setShowCharter] = useState(false)
  const charterTriggerRef = useRef<HTMLButtonElement>(null)
  const [form, setForm] = useState<SignupForm>(EMPTY_SIGNUP_FORM)
  // Contact details brought back from this device's last signup (#901), with a way to clear them.
  const [usedRemembered, setUsedRemembered] = useState(false)
  // Preview (#370): focus the result when it appears, and the submit button when going back to
  // the form (the result panel unmounts, focus would otherwise fall to <body>).
  const resultHeadingRef = useRef<HTMLHeadingElement>(null)
  const submitButtonRef = useRef<HTMLButtonElement>(null)
  const hadPreviewResult = useRef(false)
  // Between the two steps, the button that had the focus unmounts: the form's title takes it
  // when the form opens, « Continuer » (else the title) when going back. In the embedded page
  // (#948) this also brings the step into view in the site around the frame.
  const formHeadingRef = useRef<HTMLHeadingElement>(null)
  const stepFocus = useRef<"form" | "select" | null>(null)
  useEffect(() => {
    if (stepFocus.current !== step) return
    stepFocus.current = null
    if (step === "form") { formHeadingRef.current?.focus(); return }
    const visibleContinue = () => [...document.querySelectorAll<HTMLElement>("[data-continue]")].find((b) => b.offsetParent !== null) ?? null
    focusFirstAvailable([visibleContinue, titleRef.current])
  }, [step])
  // Back from the embedded confirmation (« Revenir au planning »): the title takes the focus.
  useEffect(() => {
    if (embed && takeReturnToSchedule()) titleRef.current?.focus()
  }, [embed])

  // Focus to move once React has committed the render it goes with (a dialog closed, a row removed),
  // the RoleManagerPanel pattern. Only while focus is in a dialog or was dropped to <body> by an
  // unmounted control: an answer that arrives after the user went elsewhere does not pull it back.
  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[] } | null>(null)
  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    // Dropped focus includes <main>: WebKit focuses it (tabIndex={-1}, the skip link's target) when a
    // tapped control inside it doesn't take focus, e.g. after a withdrawal removed the ✕.
    const free = isFocusDropped(active) || !!active?.closest("[role=dialog],[role=alertdialog]")
    if (free) focusFirstAvailable(focusRequest.candidates)
  }, [focusRequest])
  useEffect(() => {
    if (previewResult) {
      hadPreviewResult.current = true
      resultHeadingRef.current?.focus()
    } else if (hadPreviewResult.current) {
      hadPreviewResult.current = false
      submitButtonRef.current?.focus()
    }
  }, [previewResult])

  const storageKey = `benevoles_token_${eventSlug}`
  const myShiftIds = useMemo(() => new Set(myRegistrations.map((r) => r.shiftId)), [myRegistrations])
  const myStatus = useMemo(() => new Map(myRegistrations.map((r) => [r.shiftId, r.status])), [myRegistrations])
  // Held shifts the volunteer can't cancel online any more (#946): no ✕, a sentence instead.
  const myTokenByShift = useMemo(() => new Map(myRegistrations.map((r) => [r.shiftId, `/my/${encodeURIComponent(r.token)}`])), [myRegistrations])
  const closedShiftIds = useMemo(() => new Set(myRegistrations.filter((r) => r.cancellable === false).map((r) => r.shiftId)), [myRegistrations])
  // Held shifts by status, for the schedule: named and drawn as the visitor's own (#534).
  const heldByShift = useMemo(() => heldKinds(myRegistrations), [myRegistrations])
  // What a volunteer can read about each shift before choosing it (#1471): « Détails » in the
  // list, the line under the frise.
  const shiftDetailsMap = useMemo(() => shiftDetailsById(event?.shifts ?? []), [event?.shifts])
  // Shifts of reserved roles (#470) this visitor can't take; the server checks it again at sign-up.
  const reservedShiftIds = useMemo(
    () => new Set((event?.shifts ?? []).filter((s) => s.reserved && !allowedReserved.has(s.roleName)).map((s) => s.id)),
    [event, allowedReserved],
  )

  // Roles whose limit per person is already used by held + selected shifts (#466): their other
  // bars say so in their accessible name, before a click is refused.
  const limitReachedRoles = useMemo(() => {
    const shifts = event?.shifts ?? []
    const limits = roleLimits(shifts)
    const taken = shifts.filter((s) => myShiftIds.has(s.id) || selectedShifts.has(s.id))
    return new Map([...limits].filter(([role, max]) => taken.filter((s) => s.roleName === role).length >= max))
  }, [event, myShiftIds, selectedShifts])

  // In session the held shifts sit in the selection (#1596): the recap lists only the added ones,
  // the held ones feed its workload (#465) and overlap (#1467) notices.
  const { added: addedShifts, held: heldShifts } = useMemo(
    () => splitSessionSelection(event?.shifts ?? [], selectedShifts, myShiftIds),
    [event, selectedShifts, myShiftIds],
  )
  // One box per rule and slot among the added shifts; a key no longer offered is never sent.
  // Offered to everyone but the preview (#1921). With an address to confirm by email, or one proven
  // by the personal link or a member invite, the sign-up keeps it; otherwise a separate email asks
  // to confirm it, and the box says so.
  const seriesOffered = !previewEventId
  const seriesNeedsEmail = !(event?.requireEmailConfirmation === true || !!sessionToken || !!inviteToken)
  const seriesChoices = useMemo(() => (seriesOffered ? signupSeriesChoices(addedShifts) : []), [seriesOffered, addedShifts])
  const seriesShiftIds = seriesChoices.filter((c) => seriesChecked.has(c.key)).map((c) => c.shiftId)

  // The protection's limits (#1171) the selection would break: read with the confirm button.
  const workloadBlocked = useMemo(() => {
    if (!event?.workload || !blocksWorkload(event.workload)) return false
    const chosen = addedShifts.filter((shift) => !isWaitlistShift(shift))
    return recapWorkloadNotices(chosen, heldShifts, event.workload).length > 0
  }, [event, addedShifts, heldShifts])

  // Shifts among the current selection that require a minimum age (#192) — drives whether the
  // form asks for a date of birth.
  const ageGatedSelectedShifts = useMemo(
    () => (event?.shifts ?? []).filter((s) => selectedShifts.has(s.id) && !myShiftIds.has(s.id) && s.minAge != null),
    [event, selectedShifts, myShiftIds]
  )

  // Minors protected by the event's workload protection (#1171, lot 2): the birth date is asked too.
  const minorsProtected = !!event?.workload && workloadNeedsBirthDate(event.workload)
  const asksBirthDate = ageGatedSelectedShifts.length > 0 || minorsProtected
  // The text fields the browser refused at the last send (`invalid` event), or the form itself (a
  // phone of spaces only). Said with an explicit aria-invalid, "false" included: without it WebKit
  // reads an empty required field as invalid before anyone typed in it (VoiceOver: « invalid data »).
  const [invalidFields, setInvalidFields] = useState<ReadonlySet<SignupTextField>>(new Set())
  const flagField = (field: SignupTextField, on: boolean) =>
    setInvalidFields((current) => (current.has(field) === on ? current : withSignupFieldFlag(current, field, on)))

  // What the browser refused at the last send, said in the page's language under the field (#1719):
  // its own bubble is in the browser's language and does not name the field. One field at a time,
  // the one the browser focuses: the first `invalid` event of a send (they do not bubble, hence the
  // capture on the form). A custom question shows it through its own error line.
  const [nativeError, setNativeError] = useState<{ field: string; message: string } | null>(null)
  const nativeInvalidSeen = useRef(false)
  // The field the form's own check refused: marked invalid and described by the message at the end
  // of the form (signup-error), until it is corrected.
  const [refusedField, setRefusedField] = useState<string | null>(null)
  // Counts the refused sends: the message is a new element each time, so the same one is announced
  // again even when focus is already on the field (Enter pressed in it).
  const [refusals, setRefusals] = useState(0)
  const fieldChanged = (id: string) => {
    setNativeError((n) => (n?.field === id ? null : n))
    setRefusedField((f) => (f === id ? null : f))
  }
  function handleNativeInvalid(e: React.FormEvent<HTMLFormElement>) {
    if (nativeInvalidSeen.current) return
    nativeInvalidSeen.current = true
    setTimeout(() => { nativeInvalidSeen.current = false }, 0)
    const el = e.target as HTMLInputElement
    const question = formQuestions.find((q) => el.id === `q-${q.id}` || el.id.startsWith(`q-${q.id}-`))
    const label = question?.label ?? el.labels?.[0]?.textContent ?? ""
    const message = nativeInvalidText({ id: el.id, type: el.type, label, validity: el.validity }, tErrors)
    if (question) { setNativeError(null); setQuestionErrors(new Map([[question.id, message]])) }
    else setNativeError({ field: el.id, message })
  }
  /** A text or number question is one field; in a group of choices, the chosen one takes focus, or the first. */
  const focusQuestion = (id: string) =>
    requestAnimationFrame(() => {
      const choices = Array.from(document.getElementsByName(`q-${id}`)) as HTMLInputElement[]
      const target = document.getElementById(`q-${id}`) ?? choices.find((c) => c.checked) ?? choices[0]
      target?.focus()
    })
  const nativeErrorLine = (id: string) =>
    nativeError?.field === id ? <p id={`${id}-error`} className="text-xs text-red-700 mt-1">{nativeError.message}</p> : null
  const describedBy = (id: string, ...others: (string | false | undefined)[]) =>
    [...others, nativeError?.field === id && `${id}-error`, !!error && refusedField === id && "signup-error"].filter(Boolean).join(" ") || undefined

  // The shift roster's box (#1068): shown when the event has the roster, replaced by a sentence
  // when the birth date asked (age-gated shift, minors protected) says under 18.
  const rosterBox = signupRosterBox(!!event?.shiftRosterEnabled, asksBirthDate ? form.birthDate : "", event?.startDate ?? "")

  const conflictingShiftIds = useMemo(
    () => (event ? computeConflictingShiftIds(event.shifts, selectedShifts, myShiftIds, event.overlapsAllowed) : new Set<string>()),
    [event, selectedShifts, myShiftIds]
  )
  // The recap's amber block (#1467) is shown for a picked or held overlap the event allows: the
  // confirm button references that one element, never both recaps.
  const allowedOverlapShown = useMemo(() => {
    if (!event?.overlapsAllowed) return false
    return allowedOverlapNotices(recapShifts(addedShifts), heldShifts).length > 0
  }, [event, addedShifts, heldShifts])

  useEffect(() => {
    if (serverRendered) return
    const url = previewEventId
      ? `/api/admin/events/${previewEventId}/preview`
      : `/api/public/${eventSlug}?org=${encodeURIComponent(orgSlug)}`
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) { setLoading(false); return }
        setEvent(data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [eventSlug, orgSlug, previewEventId, serverRendered])

  useEffect(() => {
    const inviteUrl = tokenPath("/api/public/member-invite", inviteToken, `?slug=${encodeURIComponent(eventSlug)}`)
    if (!inviteUrl || previewEventId) return
    fetch(inviteUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.member) return
        setForm((f) => prefillContact(f, data.member, "form"))
        setAllowedReserved(new Set<string>(data.reservedRolesAllowed ?? []))
        // The member's own answers (#962): a poste reserved to one of them is bookable as is.
        if (Array.isArray(data.answers)) setAnswers((a) => ({ ...startingAnswers(data.answers as MyAnswerRow[]), ...a }))
        setDeclined(!!data.declined)
      })
      .catch(() => {})
  }, [inviteToken, eventSlug, previewEventId])

  useEffect(() => {
    if (previewEventId) return // a preview never picks up a volunteer's session on this browser
    // Storage may be refused or partitioned (a third-party frame, #948): no session then.
    const token = tokenOrNull(readStored(storageKey))
    const sessionUrl = tokenPath("/api/public/registrations", token)
    if (!token || !sessionUrl) return
    fetch(sessionUrl)
      .then((r) => {
        // Unknown or cancelled for good (404, never a busy or failing server): forget it, so the
        // device stops presenting a dead token at every visit.
        if (r.status === 404) removeStored(storageKey)
        return r.ok ? r.json() : null
      })
      .then((data) => {
        if (!data?.registrations) return
        const regs = toMyRegistrations(data.registrations)
        setMyRegistrations(regs)
        setSessionToken(token)
        if (data.volunteer) setForm((f) => prefillContact(f, data.volunteer, "source"))
        // Their answers for this event (#1013), as « Mes réponses » shows them: once, what was
        // already typed wins.
        if (Array.isArray(data.answers)) setAnswers((a) => ({ ...startingAnswers(data.answers as MyAnswerRow[]), ...a }))
        setSelectedShifts((prev) => {
          const next = new Set(prev)
          regs.forEach((r: MyReg) => next.add(r.shiftId))
          return next
        })
      })
      .catch(() => {})
  }, [storageKey, previewEventId])

  // Who the roster is read as (#1068): an invitation in the address, else this browser's session
  // with a confirmed place; nobody on a group link, in the embed or the preview. The server decides.
  const hasConfirmedSession = myRegistrations.some((r) => r.status === "active")
  const rosterViewer = eventPageRosterViewer({
    enabled: !!event?.shiftRosterEnabled,
    embed,
    preview: !!previewEventId,
    groupLink: groupFilter.kind !== "none" || shiftShare.kind !== "none",
    inviteToken,
    sessionToken: hasConfirmedSession ? sessionToken : null,
  })
  const rosterUrl = rosterViewer
    ? rosterViewer.kind === "invite"
      ? `/api/public/member-invite/${encodeURIComponent(rosterViewer.token)}/roster?slug=${encodeURIComponent(eventSlug)}&org=${encodeURIComponent(orgSlug)}`
      : `/api/public/registrations/${encodeURIComponent(rosterViewer.token)}/roster`
    : null
  // Read whenever the switch is on and again after the visitor's own shifts change (a withdrawal);
  // forgotten as soon as it is off, the link changes or the server says no.
  const rosterKey = `${rosterUrl}|${myRegistrations.map((r) => `${r.shiftId}:${r.status}`).join(",")}`
  useEffect(() => {
    if (!rosterOn || !rosterUrl) return
    let current = true
    fetch(rosterUrl)
      .then(async (r) => ({ ok: r.ok, status: r.status, body: await r.json().catch(() => null) }))
      .then(({ ok, status, body }) => {
        if (!current) return
        if (ok && body?.available === true && Array.isArray(body.shifts)) {
          setRosterResult({ key: rosterKey, shifts: new Map((body.shifts as ShiftRosterEntry[]).map((e) => [e.shiftId, e])) })
          if (rosterPressed.current) announce(setRosterStatus, "loaded")
        } else {
          setRosterResult({ key: rosterKey, shifts: null })
          // Refused (nothing to show for this link now): said as such, not as a failure to retry.
          announce(setRosterFailure, (ok && body?.available === false) || status === 404 ? "unavailable" : "failed")
        }
      })
      .catch(() => {
        if (!current) return
        setRosterResult({ key: rosterKey, shifts: null })
        announce(setRosterFailure, "failed")
      })
    return () => { current = false }
  }, [rosterOn, rosterUrl, rosterKey])
  const rosterLoading = rosterOn && !!rosterUrl && rosterResult?.key !== rosterKey
  // Only the answer for this very link and these shifts, only while the switch is on.
  const shownRoster = rosterOn && rosterUrl && rosterResult?.key === rosterKey ? rosterResult.shifts : null

  // Without an event from the server, « Chargement… » is all the first HTML holds: the notice of a
  // page that never started (#1343) belongs here too.
  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-screen px-4">
      {!preview && <HydrationNotice texts={notStarted} id="page-not-started" className="max-w-xl" />}
      <div role="status" className="text-gray-500">{t("loading")}</div>
    </div>
  )
  if (!event) return <div role="alert" className="flex items-center justify-center min-h-screen text-gray-500">{t("notFound")}</div>

  // Registration window (#463). This page only shows published events, or a preview of what
  // volunteers will see once published: either way, the window decides. A shift share link (#1386)
  // may accept after the close (its own rule, decided by the server): the shift is then bookable
  // even though the event's window is closed.
  const shiftShareBookable = shiftShare.kind === "bookable"
  const windowState = registrationState({ ...event, publicStatus: "published" })
  const accepting = windowState.open || shiftShareBookable
  const windowLine = shiftShareBookable ? null : rollingWindowText(event.rollingWindow, t)
  const windowClosedText = shiftShareBookable ? null : closedText(windowState, event.timeZone, t)
  const windowUntilText = shiftShareBookable ? null : untilText(windowState, event.timeZone, t)
  // A group link (#947) shows its roles only; the visitor's held and selected shifts always stay.
  // A shift share link takes precedence and is not a group filter.
  const groupFiltered = groupFilter.kind === "filtered" && !shiftShareBookable
  const keptShiftIds = new Set([...myShiftIds, ...selectedShifts])
  const sharedShifts = shiftShareBookable ? event.shifts.filter((s) => s.id === shiftShare.shiftId) : null
  const shownShifts = sharedShifts ?? (groupFiltered && !showAllRoles ? shiftsForGroup(event.shifts, groupFilter, keptShiftIds) : event.shifts)
  const groupNotice = shiftShareBookable ? null : groupNoticeText(groupFilter, t)
  const shiftsByDay = groupShiftsByDay(shownShifts)
  // A season of permanences (#866): past days left out, one month at a time from 8 dates on.
  // « Today » in the organisation's zone; the server answers the same for the days it renders.
  const longEvent = isLongEvent(event.startDate, event.endDate)
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: event.timeZone })
  const shownDays = visibleDays(Object.keys(shiftsByDay), today, longEvent)
  // A short shift among those the page shows (#1470): every shown day's frise then gets the line
  // naming the bar pointed at. Decided once, from what the page shows (a group or shared link
  // without the short poste gets no line).
  const shortShiftsLine = hasShortShift(shownDays.flatMap((day) => shiftsByDay[day] ?? []))
  const months = usesMonthView(shownDays) ? groupDaysByMonth(shownDays) : null
  const month = months ? (months.find((m) => m.key === chosenMonth) ?? months[0]) : null
  const daysOnPage = month ? month.days : shownDays
  const hasAvailableShift = anyShiftAvailable(shownShifts)
  // Coming back with the session of a sign-up on this event (#1013): the form starts from it.
  const inSession = !previewEventId && !!sessionToken && myRegistrations.length > 0
  // The questions asked for the postes of the shifts chosen (#1140), plus those already held from
  // the personal link, as the server decides. Recomputed with the selection: back on the form, a
  // question of a poste no longer chosen is gone, neither checked nor sent (what was typed in it
  // stays in memory, should the shift be chosen again).
  const askedRoles = (event?.shifts ?? []).filter((s) => selectedShifts.has(s.id) || (inSession && myShiftIds.has(s.id))).map((s) => s.roleName)
  const formQuestions = askedQuestions(event?.questions ?? [], askedRoles)

  function toggleGroupFilter() {
    if (groupFilter.kind !== "filtered") return
    const next = !showAllRoles
    setShowAllRoles(next)
    announce(setGroupNote, next ? t("group.all") : t("group.only", { name: groupFilter.name }))
  }

  /** Selects or unselects a shift; false when refused (the reason is said where it applies). */
  function toggleShift(id: string): boolean {
    keepShiftView()
    if (!accepting && !selectedShifts.has(id)) return false
    const target = event?.shifts.find((s) => s.id === id)
    if (!isShiftSelectable(target, myShiftIds)) return false
    // Reserved bars are disabled (#470); this guards any other way in.
    if (reservedShiftIds.has(id) && !selectedShifts.has(id)) return false
    // Shifts per volunteer for a role (#466): said here, before the form; the server decides.
    if (target && event && !selectedShifts.has(id)) {
      const asked = event.shifts.filter((s) => selectedShifts.has(s.id) && !myShiftIds.has(s.id))
      const held = event.shifts.filter((s) => myShiftIds.has(s.id))
      const [breach] = roleLimitBreaches([...asked, target], held, roleLimits(event.shifts))
      if (breach) {
        setLimitNoticeDay(target.date.slice(0, 10))
        announce(setLimitNotice, t("roleLimit", { max: breach.max, role: breach.roleName }))
        return false
      }
    }
    setLimitNotice("")
    setLimitNoticeDay(null)
    // The event allows overlaps (#1467): the planning no longer marks a conflict, so the existing
    // status region says the overlap and that it is allowed, once, at pick time.
    if (target && event?.overlapsAllowed && !selectedShifts.has(id)) {
      const taken = event.shifts.filter((s) => s.id !== id && (selectedShifts.has(s.id) || myShiftIds.has(s.id)))
      const label = overlappingTakenLabel(target, taken)
      if (label) announce(setLimitNotice, t("overlapAllowed", { shift: label }))
    }
    setSelectedShifts((prev) => {
      const next = new Set(prev)
      if (next.has(id)) { next.delete(id); return next }
      next.add(id)
      return next
    })
    return true
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setNativeError(null)
    // #962: the answer conditions of the shifts being added, checked with the stored answers.
    const newShifts = (event?.shifts ?? []).filter((s) => selectedShifts.has(s.id) && !myShiftIds.has(s.id))
    const answerProblems = signupAnswerConditionProblems(newShifts, answers)
    const invalid = validateSignup({
      form,
      charterAccepted,
      volunteerConventionEnabled: event?.volunteerConventionEnabled,
      requirePhone: event?.requirePhone ?? false,
      ageGatedShifts: ageGatedSelectedShifts,
      minorsProtected,
      reservedAnswerShifts: newShifts,
      answers,
    })
    if (invalid) {
      setRefusals((n) => n + 1); setInvalidCheckbox(null); setRefusedField(null)
      setFailure(null); setQuestionErrors(new Map()); setAnswerShiftErrors(new Map()); setError(signupProblemText(invalid, tErrors))
      const first = answerProblems[0]
      // Only when nothing more basic is wrong: the form's own order decides which field to show first.
      if (first && invalid.code === "answerCondition") {
        setQuestionErrors(new Map([[first.condition.questionId, signupProblemText(invalid, tErrors)]]))
        setAnswerShiftErrors(new Map(answerProblems.map((p) => [p.shiftId, answerConditionText(p.questionLabel, p.condition.answers, tErrors)])))
        focusQuestion(first.condition.questionId)
        return
      }
      setInvalidCheckbox(invalid.code === "charter" || invalid.code === "consent" ? invalid.code : null)
      const field = signupProblemField(invalid, form)
      setRefusedField(field)
      if (field) requestAnimationFrame(() => document.getElementById(field)?.focus())
      return
    }
    setInvalidCheckbox(null)
    setRefusedField(null)
    // Custom questions (#483): the same check as the server, the first refused field focused.
    const answerCheck = checkAnswers(formQuestions, answers)
    if (!answerCheck.ok) {
      setRefusals((n) => n + 1)
      setFailure(null)
      const refused = answerCheck.errors.map((e) => [e.questionId, answerProblemText(formQuestions.find((q) => q.id === e.questionId)!.label, e.problem, tErrors)] as const)
      setQuestionErrors(new Map(refused))
      setError(refused.map(([, text]) => text).join(" "))
      setAnswerShiftErrors(new Map())
      focusQuestion(answerCheck.errors[0].questionId)
      return
    }
    setQuestionErrors(new Map())
    setAnswerShiftErrors(new Map())
    if (submitting) return

    setSubmitting(true)
    setError(null)

    if (previewEventId) {
      // Preview: render what the volunteer would receive, register nothing.
      try {
        const res = await fetch(`/api/admin/events/${previewEventId}/preview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ firstName: form.firstName, lastName: form.lastName, shiftIds: Array.from(selectedShifts) }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) setError(typeof data?.error === "string" ? data.error : "Aperçu indisponible.")
        else setPreviewResult(data as PreviewResult)
      } catch {
        setError("Aperçu indisponible. Vérifiez votre connexion et réessayez.")
      } finally {
        setSubmitting(false)
      }
      return
    }

    setFailure(null)
    let res: Response
    try {
      res = await fetch("/api/public/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event!.id,
          shiftIds: Array.from(selectedShifts).filter((id) => !myShiftIds.has(id)),
          ...form,
          // Never a date typed for a shift that was then unselected: the field is no longer shown.
          birthDate: birthDateToSend(asksBirthDate, form.birthDate),
          // Proof of acceptance (#569): validateSignup already refused to get here without it.
          charterAccepted,
          // Only while the choice is shown: never for a minor, nor once hidden by a birth date. The
          // version is the text's (#1068): it says « anonyme » is an answer, not a box left unticked.
          ...(rosterBox === "choice" ? { rosterNameVisible: rosterVisibility === "name", rosterNoticeVersion: ROSTER_NOTICE_VERSION } : {}),
          // « Venir chaque mardi » (#1921): the first selected date of each rule ticked.
          ...(seriesShiftIds.length > 0 ? { seriesShiftIds } : {}),
          // Only the questions asked (#1140): the server would ignore the others anyway.
          answers: Object.fromEntries(Object.entries(answers).filter(([id]) => formQuestions.some((q) => q.id === id))),
          inviteToken: inviteToken ?? undefined,
          // The sign-up counts for the group link the page was opened with (#947).
          groupCode: attributionCode(groupFilter) ?? undefined,
          // The sign-up is for this shift only, through the shift share link (#1386).
          shiftLinkCode: shiftShareBookable ? shiftShare.code : undefined,
          // From the personal page (#1013): the changes made here are saved.
          personalToken: inSession ? sessionToken! : undefined,
        }),
      })
    } catch {
      // Everything typed stays in place; retrying is safe, the server re-sends the link instead of duplicating.
      setFailure(describeSignupFailure({ network: true }, tErrors, t, tWorkload))
      setSubmitting(false)
      focusFailure.current = true
      return
    }

    let data: Record<string, string> = {}
    try {
      data = await res.json()
    } catch {
      setFailure(describeSignupFailure({ status: res.status, network: !res.ok }, tErrors, t, tWorkload))
      setSubmitting(false)
      focusFailure.current = true
      return
    }
    setSubmitting(false)

    if (!res.ok) {
      // A refused answer (#483) marks its field, like the page's own check.
      const refused = (data as unknown as { questionErrors?: unknown }).questionErrors
      if (Array.isArray(refused)) {
        const said = refusalSentences((data as { refusal?: SignupRefusalReason }).refusal, tErrors, t, tWorkload)
        const rows = refused.filter((x): x is { questionId: string; message: string } => typeof x?.questionId === "string" && typeof x?.message === "string")
          .map((x, i) => ({ ...x, message: said?.[i] ?? x.message }))
        setQuestionErrors(new Map(rows.map((x) => [x.questionId, x.message])))
        // #962: the refused rows say the same, next to the shift.
        const ids = (data as unknown as { reservedAnswerShiftIds?: unknown }).reservedAnswerShiftIds
        if (Array.isArray(ids) && typeof rows[0]?.message === "string") {
          setAnswerShiftErrors(new Map(ids.filter((id): id is string => typeof id === "string").map((id, i) => [id, (rows[i] ?? rows[0]).message])))
        }
      }
      // A field only the server refuses (« lea@exemple » passes the browser's check): said under it,
      // where the focus goes, like a field the browser refuses.
      const refusal = (data as { refusal?: SignupRefusalReason }).refusal
      const fieldId = refusal?.code !== "invalid" ? null : refusal.field === "email" ? "reg-email" : refusal.field === "birthDate" ? "reg-birthdate" : null
      const field = fieldId && document.getElementById(fieldId)
      const fieldText = field && refusalSentences(refusal, tErrors, t, tWorkload)?.[0]
      if (field && fieldText) {
        setNativeError({ field: field.id, message: fieldText })
        setRefusedField(field.id)
        requestAnimationFrame(() => field.focus())
        return
      }
      // Errors never carry a management token (#285): the owner gets it by email instead.
      setFailure(describeSignupFailure({ status: res.status, body: data }, tErrors, t, tWorkload))
      // The server refused the convention (#569): back to the checkbox, the alert is still announced.
      if (data.field === "charterAccepted") {
        // Stale page (#1468): the convention was turned on after this page loaded, so there is
        // no box to mark or focus. The failure message takes focus and says to reload the page.
        const box = conventionAsked ? document.getElementById("reg-charter") : null
        if (box) {
          setCharterAccepted(false)
          setInvalidCheckbox("charter")
          requestAnimationFrame(() => box.focus())
        } else {
          setInvalidCheckbox(null)
          focusFailure.current = true
        }
        return
      }
      focusFailure.current = true
      return
    }

    // No editToken when the address already belonged to a volunteer and nothing proved the
    // submitter owns it: the management link then only goes out by email (#285).
    saveRememberedContact(form)
    if (data.editToken) writeStored(storageKey, data.editToken)
    // « Venir chaque mardi » (#1921): with the link, the dates added; waiting for the email's
    // link; or to turn on from the personal page (the server stored nothing without proof).
    const series: SignupSeriesOutcome | null = seriesShiftIds.length === 0 ? null
      : data.editToken ? Number((data as { seriesDates?: number }).seriesDates ?? 0)
      : data.emailConfirmation ? "pending" : "link"
    router.push(successPath(eventSlug, { ...data, series, updated: (data as unknown as { updated?: SignupUpdates }).updated }, searchParams, embed))
  }

  function quitSession() {
    removeStored(storageKey)
    forgetRememberedContact()
    setUsedRemembered(false)
    setMyRegistrations([])
    setSessionToken(null)
    setSelectedShifts(new Set())
    setForm(EMPTY_SIGNUP_FORM)
    setRosterVisibility(null)
    setAnswers({})
    setQuestionErrors(new Map())
    requestAnimationFrame(() => titleRef.current?.focus())
  }

  // Another event's signup on this device (#901) fills the empty contact fields when the form
  // opens. An invitation brings its own member, and this event's session its own volunteer.
  function openForm() {
    stepFocus.current = "form"
    setStep("form")
    if (previewEventId || inviteToken || myRegistrations.length > 0) return
    const remembered = loadRememberedContact()
    if (!remembered) return
    setForm((f) => prefillContact(f, remembered, "form"))
    setUsedRemembered(true)
  }

  // A shared device (#901): someone else's details go, and so does the memory of them.
  function forgetContact() {
    forgetRememberedContact()
    setUsedRemembered(false)
    setForm((f) => ({ ...f, firstName: "", lastName: "", email: "", phone: "" }))
    setRosterVisibility(null)
    announce(setActionNotice, tForm("remembered.forgotten"))
    requestAnimationFrame(() => document.getElementById("reg-firstname")?.focus())
  }

  // The charter closes back to its link (ModalShell also restores its opener; WebKit never focused a tapped one).
  function closeCharter() {
    setShowCharter(false)
    setFocusRequest({ candidates: [charterTriggerRef.current] })
  }

  // orgSlug is received as prop but only used in the storageKey (already included via eventSlug)
  void orgSlug

  // A held shift's ✕ in a ShiftRow: ask before cancelling. The ✕, its list and its place there
  // are kept for the focus once the dialog closes.
  function requestCancel(s: Shift, trigger: HTMLButtonElement) {
    const reg = myRegistrations.find((r) => r.shiftId === s.id)
    if (!reg) return
    const list = trigger.closest("[data-shift-list]")
    const index = list ? [...list.querySelectorAll("button")].indexOf(trigger) : -1
    withdrawFrom.current = { trigger, list, index }
    setWithdrawError(null)
    setWithdrawMessage("")
    setPendingCancel({ token: reg.token, shiftId: s.id, label: s.label || s.roleName, status: reg.status, when: { date: s.date, startTime: s.startTime, endTime: s.endTime } })
  }

  const shiftBar = (shiftId: string) => () => document.querySelector<HTMLElement>(`[data-shift-id="${CSS.escape(shiftId)}"]`)

  /** « Non, garder », Escape or « Fermer »: back to the ✕ (WebKit never focused a tapped one), else its bar, else the title. */
  function keepRegistration() {
    if (withdrawingRef.current || !pendingCancel) return
    const from = withdrawFrom.current
    setPendingCancel(null)
    setWithdrawError(null)
    setFocusRequest({ candidates: [from?.trigger, shiftBar(pendingCancel.shiftId), titleRef.current] })
  }

  /**
   * The withdrawal, with the dialog open until the server answers. A failure is said in the dialog
   * and removes nothing; a success removes the shift, closes the dialog, announces the result once
   * and moves focus to the row now at the ✕'s place (else the last one), else the shift's bar, else
   * the title.
   */
  async function withdraw() {
    const pending = pendingCancel
    if (!pending || withdrawingRef.current) return
    withdrawingRef.current = true
    setWithdrawing(true)
    setWithdrawError(null)
    let failure: WithdrawFailure | null = null
    const url = tokenPath("/api/public/registrations", pending.token)
    try {
      // Not a token (never from the server): nothing to cancel, said like an unknown link.
      const res = url ? await fetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: withdrawMessage }),
      }) : null
      if (!res) failure = { status: 404 }
      else if (!res.ok) {
        // Too late to cancel online (#946): the server says why, in words for the volunteer.
        const body = res.status === 409 ? await res.json().catch(() => null) : null
        failure = { status: res.status, error: typeof body?.error === "string" ? body.error : undefined, reason: body?.reason }
      }
    } catch {
      failure = { network: true }
    }
    withdrawingRef.current = false
    setWithdrawing(false)

    if (failure) {
      if (failure.status === 409) setMyRegistrations((prev) => prev.map((r) => (r.token === pending.token ? { ...r, cancellable: false } : r)))
      setWithdrawError(withdrawFailureText(failure, tWithdraw, teamNameOf(event?.organizationName)))
      // Already there after a keyboard press; WebKit leaves a tapped button unfocused. Refused for
      // good (#946): the confirm button goes, focus on « J'ai compris ».
      setFocusRequest({ candidates: [() => (failure?.status === 409 ? withdrawKeepRef.current : withdrawConfirmRef.current)] })
      return
    }

    // The device's session is one registration's token: if it was this one, it is dead now. Move
    // to a registration still held, or forget the session when none is left.
    const nextToken = sessionTokenAfterWithdrawal(sessionToken, pending.token, myRegistrations.filter((r) => r.token !== pending.token))
    if (nextToken !== sessionToken) {
      setSessionToken(nextToken)
      if (nextToken) writeStored(storageKey, nextToken)
      else removeStored(storageKey)
    }

    const from = withdrawFrom.current
    const shift = event?.shifts.find((s) => s.id === pending.shiftId)
    setMyRegistrations((prev) => prev.filter((r) => r.token !== pending.token))
    setSelectedShifts((prev) => { const next = new Set(prev); next.delete(pending.shiftId); return next })
    setPendingCancel(null)
    if (shift) announce(setActionNotice, withdrawDoneText(pending.status, { ...shift, label: pending.label }, tWithdraw))
    setFocusRequest({
      candidates: [
        () => {
          if (!from?.list?.isConnected || from.index < 0) return null
          const buttons = [...from.list.querySelectorAll<HTMLElement>("button")]
          return buttons[from.index] ?? buttons[buttons.length - 1]
        },
        shiftBar(pending.shiftId),
        titleRef.current,
      ],
    })
  }

  const allSelectedShifts = event.shifts.filter((s) => selectedShifts.has(s.id))
  const newShiftIds = new Set(allSelectedShifts.map((s) => s.id).filter((id) => !myShiftIds.has(id)))
  // The fixed « Continuer » bar of the shift choice, below lg (see the footer's bottom room).
  const showMobileCta = !previewResult && step === "select" && newShiftIds.size > 0
  // Embedded (#948): a resized frame is as tall as its content, a bar fixed to its bottom would sit
  // far below the visitor's screen. The button follows the selection instead.
  const fixedMobileCta = showMobileCta && !embed

  // The organiser's colour (#300): a band behind the title, neutral header otherwise.
  const accent = eventAccent(event.accentColorKey)

  const page = (
    <div className={embed ? "bg-gray-50" : "min-h-screen bg-gray-50"}>
      {/* The « auto » view (part B): one media query, computed from this event's width, replaces the
          fixed `sm` breakpoint for the two view wrappers and the toggle's pressed look. Only a
          number is interpolated, never anything typed by an organiser. */}
      {fromWidth !== null && fromWidth > 0 && <style>{shiftViewBreakpointCss(fromWidth)}</style>}
      {/* The preview sits inside the admin layout, which already has its own skip link and main. */}
      {!preview && <SkipLink />}
      {preview && (
        <div className="bg-amber-50 border-b border-amber-300 px-4 py-3 text-sm text-amber-950">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 flex-wrap">
            <p>
              <strong>Aperçu</strong> : la page telle que la verront les bénévoles
              {event.publicStatus === "published" ? "" : ", alors que l'événement n'est pas encore publié"}. Rien n'est enregistré ni envoyé.
            </p>
            <div className="flex items-center gap-x-4 gap-y-1 flex-wrap">
              <Link href={preview.adminEventUrl} className="font-medium underline underline-offset-2">Retour à l&apos;événement</Link>
              {preview.helpLink}
            </div>
          </div>
        </div>
      )}
      <header className={`px-4 py-4 ${accent ? accent.band : "bg-white border-b border-gray-200"}`}>
        <div className="max-w-6xl mx-auto">
          <div className={`flex items-center ${embed ? "justify-end" : "justify-between"}`}>
            {/* Embedded (#948): no way back to the organisation's site, the frame is the association's. */}
            {!embed && <Link
              href={preview ? preview.adminEventUrl : "/"}
              className={`text-sm rounded focus-visible:outline-2 focus-visible:outline-offset-2 ${accent ? `underline underline-offset-2 ${accent.focus}` : "text-blue-600 focus-visible:outline-blue-600"}`}
            >
              <span aria-hidden="true">← </span>{t("header.back")}
            </Link>}
            {myRegistrations.length > 0 && (
              <div className="flex items-center gap-2">
                <span className={`text-sm font-medium ${accent ? "" : "text-gray-600"}`}>
                  {t.rich("header.session", { name: `${form.firstName} ${form.lastName}`, hidden })}
                </span>
                <button
                  type="button"
                  onClick={quitSession}
                  className={`text-xs transition-colors border rounded-lg px-2 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 ${accent ? `border-white/70 hover:bg-white/15 ${accent.focus}` : "text-gray-500 hover:text-red-700 border-gray-200 focus-visible:outline-blue-600"}`}
                >
                  {t("header.quitSession")}
                </button>
              </div>
            )}
          </div>
          {event.organizationLogo ? (
            <div className="flex items-center gap-2 mt-2">
              <OrgLogoImage logo={event.organizationLogo} organizationName={event.organizationName} nameShownBeside maxWidth={120} maxHeight={40} />
              <p className={`min-w-0 break-words text-xs font-medium ${accent ? accent.soft : "text-gray-500"}`}>{event.organizationName}</p>
            </div>
          ) : (
            <p className={`wrap-anywhere text-xs font-medium mt-2 ${accent ? accent.soft : "text-gray-500"}`}>{event.organizationName}</p>
          )}
          <h1 id="event-title" ref={titleRef} tabIndex={-1} className={`text-xl font-bold focus:outline-none ${accent ? "" : "text-gray-900"}`}>{event.title}</h1>
          {(event.location || coordinatesOf(event)) && (
            <p className={`text-sm ${accent ? accent.soft : "text-gray-500"}`}>
              <span aria-hidden="true">📍 </span>{event.location || t("header.meetingPoint")}
              {coordinatesOf(event) && (
                <>
                  {" "}
                  <a href={osmLink(coordinatesOf(event)!)} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 whitespace-nowrap rounded focus-visible:outline-2 focus-visible:outline-offset-2 ${accent ? accent.focus : "text-blue-700 focus-visible:outline-blue-600"}`}>
                    {t.rich("header.map", { hidden })}
                  </a>
                </>
              )}
            </p>
          )}
        </div>
      </header>

      <ContentLandmark preview={!!preview} className={`max-w-6xl mx-auto px-4 py-6 ${embed ? "pb-6" : "pb-28"} lg:pb-10 space-y-4`}>
        {windowClosedText && (
          <p id="registration-window-msg" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">{windowClosedText}</p>
        )}
        {windowUntilText && <p className="text-sm text-gray-700">{windowUntilText}</p>}
        {/* Rolling window (#1922): said only while signing up is possible and dates are held back. */}
        {accepting && windowLine && <p id="shifts-window-msg" className="text-sm text-gray-700">{windowLine}</p>}
        {/* A page that never started (#1343): shifts cannot be chosen. Not in the organiser's
            preview, not when nothing can be chosen anyway. */}
        {!preview && accepting && <HydrationNotice texts={notStarted} id="page-not-started" />}
        {reservedShiftIds.size > 0 && (
          <p id="reserved-roles-msg" className="text-sm text-gray-700">{t("reservedRoles", { reserved: tSchedule("word.reserved") })}</p>
        )}
        {event.publicInstructions && (
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-sm text-blue-800">
            {event.publicInstructions}
          </div>
        )}

        {/* « Je ne suis pas disponible » (#558): only from an invitation link, only before any
            registration on this event — the open question answers "no" to offering it again once
            every shift has been withdrawn, and this page only ever sees the current session. */}
        {inviteToken && !preview && myRegistrations.length === 0 && !previewResult && (
          <DeclineInvite token={inviteToken} eventSlug={eventSlug} initialDeclined={declined} autoOpen={autoOpenDecline} fallbackFocusOnClose={() => titleRef.current} describedBy={accepting ? hydrationNoticeId(hydrated, "page-not-started") : undefined} />
        )}

        {event.pages.length > 0 && (
          <nav aria-label={t("header.pages")} className="flex flex-wrap gap-2">
            {event.pages.map((p) => (
              <Link
                key={p.slug}
                href={preview ? `${preview.adminEventUrl}/pages` : `/${eventSlug}/${p.slug}`}
                {...(embed ? { target: "_blank", rel: "noopener" } : {})}
                className="text-sm text-blue-600 border border-blue-200 px-3 py-1.5 rounded-full hover:bg-blue-50 transition-colors"
              >
                {p.title}
                {embed && <>{" "}<span className="sr-only">{t("newTab")}</span></>}
              </Link>
            ))}
          </nav>
        )}

        {previewResult && (
          <section aria-labelledby="preview-result-heading" className="bg-white border border-amber-300 rounded-2xl p-5 space-y-4">
            <h2 id="preview-result-heading" tabIndex={-1} ref={resultHeadingRef} className="text-lg font-semibold text-gray-900 focus:outline-none">
              Aperçu de la confirmation (rien n&apos;a été enregistré)
            </h2>
            {previewResult.waitlistedShiftIds.length > 0 && (
              <p className="text-sm text-amber-950">
                {previewResult.waitlistedShiftIds.length} créneau{previewResult.waitlistedShiftIds.length > 1 ? "x" : ""} déjà complet{previewResult.waitlistedShiftIds.length > 1 ? "s" : ""} : le bénévole y serait placé en liste d&apos;attente et recevrait un autre email.
              </p>
            )}
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Message affiché après l&apos;inscription</h3>
              <p className="text-sm text-gray-700 mt-1 whitespace-pre-line">
                {previewResult.confirmationMessage || "Aucun message de confirmation personnalisé (réglable dans les paramètres de l'événement)."}
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Email de confirmation : {previewResult.subject}</h3>
              <iframe
                title={`Aperçu de l'email : ${previewResult.subject}`}
                srcDoc={previewResult.html}
                sandbox=""
                className="mt-2 w-full h-[70vh] max-h-[32rem] border border-gray-200 rounded-xl bg-white"
              />
              <p className="text-xs text-gray-600 mt-1">Le lien personnel de l&apos;email est factice dans cet aperçu.</p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewResult(null)}
              className="text-sm font-medium text-blue-700 underline underline-offset-2"
            >
              Revenir au formulaire
            </button>
          </section>
        )}

        {!previewResult && step === "select" && (
          <>
            {/* Always mounted, for the announcement; the visible note sits under the day's schedule. */}
            <p role="status" className="sr-only">{limitNotice}</p>
            {error && (
              <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700 flex items-start gap-2">
                <span className="flex-1">{error}</span>
                <button type="button" onClick={() => { setError(null); titleRef.current?.focus() }} aria-label={t("closeError")} className="min-h-6 min-w-6 text-red-700 hover:text-red-900 flex-shrink-0"><span aria-hidden="true">✕</span></button>
              </div>
            )}

            {/* Share link for one shift (#1386): the shift the organisation needs people for, or
                the notice that it is no longer bookable and the whole event is shown instead. */}
            {shiftShareBookable && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
                <p>{t("shared.heading")}</p>
                {!windowState.open && <p className="mt-1">{t("shared.afterClose")}</p>}
              </div>
            )}
            {shiftShare.kind === "unavailable" && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">{t("shared.unavailable")}</p>
            )}

            {proposedShiftId && (() => {
              const proposed = event.shifts.find((s) => s.id === proposedShiftId)
              const state = proposedShiftState(proposed, { myShiftIds, selected: selectedShifts, reservedIds: reservedShiftIds, accepting })
              const text = t(`proposed.${state}`, { shift: proposed ? spokenShift(proposed) : "" })
              return (
                <div className={`rounded-xl border p-4 text-sm ${state === "unavailable" ? "border-amber-300 bg-amber-50 text-amber-950" : "border-blue-200 bg-blue-50 text-blue-950"}`}>
                  {/* Focused after « Je prends ce créneau »: the button is gone, this says what happened. */}
                  <p ref={proposalTextRef} tabIndex={-1} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded">{text}</p>
                  {proposed && (state === "offer" || state === "waitlist") && (
                    <button
                      type="button"
                      onClick={() => {
                        if (toggleShift(proposed.id)) requestAnimationFrame(() => proposalTextRef.current?.focus())
                      }}
                      className="mt-3 min-h-11 rounded-xl bg-blue-700 px-4 font-medium text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      {t(state === "offer" ? "proposed.take" : "proposed.join")}
                    </button>
                  )}
                </div>
              )
            })()}

            {/* Share link per group (#947): which group the page is for, and the way out of the filter.
                One button whose label flips, so the focus stays on it; the result is announced. */}
            {groupFiltered && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950 flex flex-wrap items-center justify-between gap-3">
                <p className="min-w-0 break-words">
                  {showAllRoles ? t("group.all") : t("group.line", { name: groupFilter.name, count: groupFilter.roleNames.length })}
                </p>
                <button
                  type="button"
                  onClick={toggleGroupFilter}
                  className="min-h-11 rounded-xl border border-blue-700 bg-white px-4 font-medium text-blue-800 hover:bg-blue-100 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {showAllRoles ? t("group.backToGroup", { name: groupFilter.name }) : t("group.showAll")}
                </button>
              </div>
            )}
            {groupFiltered && <p role="status" className="sr-only">{groupNote}</p>}
            {groupNotice && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">{groupNotice}</p>
            )}

            {/* Frise or Liste (#808), once above every day; the pressed state says which is shown.
                « Voir qui est inscrit » (#1068) beside it, a separate switch, only for an identified
                visitor; its label never changes. */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Named by visible words, each choice with a small picture of what it shows (#1407):
                the two words alone were easy to miss on a phone. While the width is unknown
                (« auto »), the look of the pressed button follows the CSS breakpoint. */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span id="shift-view-label" className="text-sm text-gray-700">{t("view.label")}</span>
            <div
              role="group"
              aria-labelledby="shift-view-label"
              aria-describedby={!preview && accepting ? hydrationNoticeId(hydrated, "page-not-started") : undefined}
              className="inline-flex rounded-xl border border-gray-300 text-sm"
              // The one-time hint (part C) stops on the first interaction with these buttons.
              onPointerDown={() => setHintActive(false)}
              onFocusCapture={() => setHintActive(false)}
            >
              {(["frise", "liste"] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={shiftView === "auto" ? undefined : shiftView === view}
                  onClick={() => chooseShiftView(view)}
                  className={`inline-flex min-h-11 items-center gap-2 px-4 font-medium transition-colors first:rounded-l-[11px] last:rounded-r-[11px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 forced-colors:aria-pressed:bg-[Highlight] ${SHIFT_VIEW_BUTTON_LOOK[shiftViewButtonLook(view, shiftView)]} ${view === "frise" && hintActive && shiftView === "liste" ? "shift-view-hint" : ""}`}
                >
                  <ShiftViewIcon view={view} />
                  {t(`view.${view}`)}
                </button>
              ))}
            </div>
            </div>
            {rosterUrl && (
              // A switch (DESIGN.md §5), not a third view: an on/off display setting beside the
              // group, its label constant, the whole line its 44 px target.
              <Switch
                checked={rosterOn}
                describedBy={rosterOn ? "roster-switch-explain" : undefined}
                onToggle={() => { rosterPressed.current = true; setRosterOn((on) => !on); setRosterResult(null); setRosterStatus(""); setRosterFailure("") }}
                data-roster-switch
              >
                {t("roster.switch")}
              </Switch>
            )}
            </div>
            {/* Turning the phone is the other way to the timeline (part D). Its line is reserved
                from the server HTML on, inside a wrapper the event's media query shows only below
                the threshold, on a touch device held upright: nothing moves when hydration shows
                it. The wrapper exists only while the list is (or may be) the view shown: once
                « Frise » is chosen, the timeline is shown and the reserved line would be an empty
                band; a display:none element adds no `space-y` space either. `invisible` keeps it
                out of the accessibility tree until the condition holds, and keeps its place when
                the condition stops, so the list does not move under the finger. Not a live region,
                not tied to the group. */}
            {!preview && !embed && fromWidth !== null && fromWidth > 0 && shiftView !== "frise" && (
              <div className="event-shift-rotate-narrow">
                <p className={`text-sm text-gray-700 ${rotateHint ? "" : "invisible"}`}>{t("view.rotate", { frise: t("view.frise") })}</p>
              </div>
            )}
            {/* The guide's page on reading the schedule (#1096); in a sentence, not beside the switches. */}
            <p className="text-sm text-gray-700">{t.rich("view.guide", { hidden, link: (text) => <DocMoreLink href={docHref(SECTION_DOC_LINKS.benevole.chooseShifts)}>{text}</DocMoreLink> })}</p>
            {rosterUrl && rosterOn && (
              <p id="roster-switch-explain" className="text-sm text-gray-700">
                {t("roster.explain", { word })}
                {/* Visible only: the result is said once by the status line below (DESIGN.md). */}
                {rosterLoading && <span className="ml-1 text-gray-600">{t("roster.loading")}</span>}
              </p>
            )}
            {rosterUrl && (
              <>
                <p role="status" className="sr-only">{rosterStatus && t(`roster.${rosterStatus}`)}</p>
                <p role="alert" className={rosterFailure && rosterOn ? "rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950" : "sr-only"}>{rosterOn && rosterFailure ? t(`roster.${rosterFailure}`, { switch: t("roster.switch") }) : ""}</p>
              </>
            )}

            {/* minmax(0,1fr): the timelines column may shrink below the chart width and scroll */}
            <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8 lg:items-start">
              {/* Left: timelines */}
              <div className="space-y-6" ref={timelineColumnRef} onFocusCapture={keepShiftView}>
                {months && month && (
                  // A view filter of this page, not navigation, like « Affichage des créneaux ».
                  <MonthPicker
                    months={months}
                    current={month.key}
                    onChoose={(key, source) => {
                      const m = months.find((x) => x.key === key)
                      if (!m) return
                      setChosenMonth(m.key)
                      // The list already reads its new option: only a button choice is said again.
                      setMonthNote(source === "list" ? "" : t("monthShown", { month: m.label, count: m.days.length }))
                    }}
                  />
                )}
                {months && <p aria-live="polite" className="sr-only">{monthNote}</p>}
                {longEvent && shownDays.length === 0 && (
                  <p className="text-center py-8 text-gray-700">{t("noDate")}</p>
                )}
                {daysOnPage.map((day) => [day, shiftsByDay[day]] as const).map(([day, dayShifts]) => {
                  const dayShows = (event.showSchedule ?? []).filter((s) => s.date === day)
                  // Measured: the sentence is only true when this day's chart really scrolls
                  // (its min-width exceeds the card's inner width, borders excluded). Not in the
                  // server HTML: the width is unknown there.
                  const axis = daySpan({ shifts: dayShifts, shows: dayShows })
                  const chartOverflows = hydrated && timelineColumnWidth !== null && !!axis
                    && chartMinWidth(axis.span) > timelineColumnWidth - 2
                  return (
                    <div key={day}>
                      <h2 className="text-sm font-semibold text-gray-600 mb-3">
                        {formatCalendarDay(day)}
                      </h2>
                      {shiftView === "frise" && chartOverflows && (
                        <p className="text-[11px] text-gray-500 text-center mb-1.5">
                          <span aria-hidden="true">← </span>{t("view.scroll")}<span aria-hidden="true"> →</span>
                        </p>
                      )}
                      {/* « auto » (#1407): both views, split by this event's own breakpoint (the
                          <style> above); display:none keeps the hidden one out of the tab order
                          and the reading. */}
                      {shiftView !== "frise" && (
                        <div className={shiftView === "auto" ? "event-shift-view-narrow" : undefined}>
                        <ShiftDayList
                          shifts={dayShifts}
                          shows={dayShows}
                          selected={selectedShifts}
                          held={heldByShift}
                          conflicts={conflictingShiftIds}
                          onToggle={toggleShift}
                          locked={!accepting}
                          lockedMessageId={!accepting ? "registration-window-msg" : undefined}
                          reservedMessageId={reservedShiftIds.size > 0 ? "reserved-roles-msg" : undefined}
                          limitReachedRoles={limitReachedRoles}
                          reservedShiftIds={reservedShiftIds}
                          dayLabel={formatCalendarDay(day)}
                          roster={shownRoster}
                          details={shiftDetailsMap}
                          sectors={event.sectors}
                        />
                        </div>
                      )}
                      {shiftView !== "liste" && (
                        <div className={shiftView === "auto" ? "event-shift-view-wide" : undefined}>
                      <DayTimeline
                        shifts={dayShifts}
                        shows={dayShows}
                        selected={selectedShifts}
                        held={heldByShift}
                        conflicts={conflictingShiftIds}
                        onToggle={toggleShift}
                        locked={!accepting}
                        describedBy={[!accepting && "registration-window-msg", reservedShiftIds.size > 0 && "reserved-roles-msg"].filter(Boolean).join(" ") || undefined}
                        limitReachedRoles={limitReachedRoles}
                        reservedShiftIds={reservedShiftIds}
                        dayLabel={formatCalendarDay(day)}
                        roster={shownRoster}
                        details={shiftDetailsMap}
                        shortShifts={shortShiftsLine}
                        sectors={event.sectors}
                      />
                        </div>
                      )}
                      {limitNotice && limitNoticeDay === day && (
                        <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-950">{limitNotice}</p>
                      )}
                    </div>
                  )
                })}

                {!hasAvailableShift && (
                  <div className="text-center py-8 text-gray-500">
                    <p className="text-lg font-medium">{noShiftText(shownShifts, groupFiltered && !showAllRoles, t)}</p>
                    <p className="text-sm mt-1">{t("noShift.thanks")}</p>
                  </div>
                )}

                {/* Mobile: selected shifts summary card */}
                {allSelectedShifts.length > 0 && (
                  <div data-shift-list className="lg:hidden rounded-xl border border-gray-200 bg-white overflow-hidden divide-y divide-gray-100">
                    {allSelectedShifts.map((s) => <ShiftRow key={s.id} shift={s} registered={myShiftIds.has(s.id)} status={myStatus.get(s.id)} cancellable={!closedShiftIds.has(s.id)} personalHref={myTokenByShift.get(s.id)} newTab={embed} selected={selectedShifts.has(s.id)} onCancel={(trigger) => requestCancel(s, trigger)} onRemove={() => toggleShift(s.id)} notice={answerShiftErrors.get(s.id)} />)}
                  </div>
                )}
              </div>

              {/* Desktop right sidebar */}
              <div className="hidden lg:block">
                <div className="sticky top-6 space-y-4">
                  {/* Event info card */}
                  <div className="bg-white rounded-2xl border border-gray-200 p-5">
                    <p className="wrap-anywhere text-xs text-gray-500 font-semibold mb-1">{event.organizationName}</p>
                    <p className="text-sm font-bold text-gray-900">{event.title}</p>
                    {event.description && (
                      <p className="text-sm text-gray-500 mt-2 leading-relaxed line-clamp-4">{event.description}</p>
                    )}
                    <div className="mt-3 pt-3 border-t border-gray-100 space-y-1.5 text-xs text-gray-500">
                      <div>
                        <span aria-hidden="true">📅 </span>{formatCalendarDay(event.startDate)}
                        {event.startDate !== event.endDate && ` – ${formatCalendarDay(event.endDate)}`}
                      </div>
                      {event.location && <div><span aria-hidden="true">📍 </span>{event.location}</div>}
                    </div>
                  </div>

                  {/* Selected shifts + CTA */}
                  {allSelectedShifts.length > 0 && (
                    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                      <p className="px-4 pt-3 pb-2 text-xs font-semibold text-gray-500 border-b border-gray-100">
                        {t("chosenShifts")}
                      </p>
                      <div data-shift-list className="divide-y divide-gray-100">
                        {allSelectedShifts.map((s) => <ShiftRow key={s.id} shift={s} compact registered={myShiftIds.has(s.id)} status={myStatus.get(s.id)} cancellable={!closedShiftIds.has(s.id)} personalHref={myTokenByShift.get(s.id)} newTab={embed} selected={selectedShifts.has(s.id)} onCancel={(trigger) => requestCancel(s, trigger)} onRemove={() => toggleShift(s.id)} notice={answerShiftErrors.get(s.id)} />)}
                      </div>
                      {newShiftIds.size > 0 && (
                        <div className="p-3 border-t border-gray-100">
                          <button
                            data-continue
                            onClick={openForm}
                            className="w-full bg-blue-600 text-white rounded-xl py-3 text-sm font-semibold hover:bg-blue-700 motion-safe:active:scale-[0.98] transition-all"
                          >
                            {t("continue", { count: newShiftIds.size })}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* « J'ai perdu mon lien personnel » (#1097): the request of the « Ce lien ne fonctionne
                pas » page (same route, limits and neutral answer, no link on screen, #285) for a
                visitor without a session. A native disclosure; under lg its controls keep clear of
                the fixed « Continuer » bar when focused (scroll-margin, WCAG 2.4.11). */}
            {showsLostLinkEntry({ preview: !!preview, sessionRegistrations: myRegistrations.length }) && (
              <details className="group scroll-mb-32 lg:scroll-mb-0">
                <summary className="inline-flex min-h-11 lg:min-h-6 cursor-pointer list-none items-center gap-1 rounded py-0.5 text-sm font-medium text-blue-700 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 scroll-mb-32 lg:scroll-mb-0 [&::-webkit-details-marker]:hidden">
                  {/* Underline on the words only: on the summary it would turn with the ▸ once open. */}
                  <span aria-hidden="true" className="inline-block motion-safe:transition-transform group-open:rotate-90">▸</span>
                  <span className="underline underline-offset-2">{t("lostLink.summary")}</span>
                </summary>
                <div className="mt-3 max-w-md rounded-2xl border border-gray-200 bg-white p-4 space-y-3">
                  <LinkRequestForm variant="lost" scrollClass="scroll-mb-32 lg:scroll-mb-0" />
                  <p className="text-xs"><DocMoreLink href={PERSONAL_LINK_DOC_LINKS.lostLink} className="scroll-mb-32 lg:scroll-mb-0">{t.rich("lostLink.guide", { hidden })}</DocMoreLink></p>
                </div>
              </details>
            )}

            {/* Embedded, mobile: the same button after the selection, in the flow of the page. */}
            {showMobileCta && embed && (
              <div className="lg:hidden">
                <button
                  data-continue
                  onClick={openForm}
                  className="w-full bg-blue-600 text-white rounded-2xl py-4 text-base font-semibold hover:bg-blue-700 motion-safe:active:scale-[0.98] transition-all"
                >
                  {t("continue", { count: newShiftIds.size })}
                </button>
              </div>
            )}

            {/* Mobile: fixed bottom CTA */}
            {fixedMobileCta && (
              <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none">
                {/* Forced colours drop the gradient and the button's shadow (#1717): the bar becomes an
                    opaque strip with an edge, and takes the pointer so a row hidden under it is
                    not activated through it. */}
                <div data-continue-bar className="max-w-2xl mx-auto px-4 pb-5 pt-10 bg-gradient-to-t from-gray-50 via-gray-50/90 to-transparent pointer-events-none forced-colors:pt-5 forced-colors:bg-[Canvas] forced-colors:border-t forced-colors:border-[CanvasText] forced-colors:pointer-events-auto">
                  <button
                    data-continue
                    onClick={openForm}
                    className="w-full bg-blue-600 text-white rounded-2xl py-4 text-base font-semibold shadow-xl hover:bg-blue-700 motion-safe:active:scale-[0.98] transition-all pointer-events-auto"
                  >
                    {t("continue", { count: newShiftIds.size })}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {!previewResult && step === "form" && (
          <div className="lg:grid lg:grid-cols-[1fr_300px] lg:gap-8 lg:items-start">
            {/* Desktop right sidebar for form step: first in the DOM so the recap is read before the confirm button, placed on the right by the grid. */}
            <div className="hidden lg:block lg:col-start-2 lg:row-start-1">
              <div className="sticky top-6 bg-white rounded-2xl border border-gray-200 overflow-hidden">
                <SignupRecap
                  shifts={addedShifts}
                  requirePhone={event.requirePhone}
                  phoneGiven={form.phone.trim().length > 0}
                  commentGiven={form.comment.trim().length > 0}
                  answeredQuestions={visibleQuestions(formQuestions, answers).filter((q) => { const v = answers[q.id]; return Array.isArray(v) ? v.length > 0 : !!v && String(v).trim() !== "" }).map((q) => q.label)}
                  heldShifts={heldShifts}
                  timeZone={event.timeZone}
                  workload={event.workload}
                  birthDate={birthDateToSend(asksBirthDate, form.birthDate)}
                  variant="sidebar"
                  eventOverlapsAllowed={event.overlapsAllowed}
                />
                <div className="px-4 py-3 border-t border-gray-100 bg-gray-50">
                  <p className="wrap-anywhere text-[11px] text-gray-500 font-medium">{event.organizationName}</p>
                  <p className="text-sm font-semibold text-gray-800 mt-0.5">{event.title}</p>
                  {event.location && <p className="text-xs text-gray-500 mt-1"><span aria-hidden="true">📍 </span>{event.location}</p>}
                </div>
              </div>
            </div>
            {/* Form */}
            <div className="bg-white rounded-2xl border border-blue-200 p-5 lg:col-start-1 lg:row-start-1">
              <div className="flex items-center gap-2 mb-5">
                <button onClick={() => { stepFocus.current = "select"; setStep("select") }} className="text-blue-600 text-sm"><span aria-hidden="true">← </span>{t("header.back")}</button>
                <h2 ref={formHeadingRef} tabIndex={-1} className="text-base font-semibold text-gray-800 focus:outline-none">{tForm("title")}</h2>
              </div>

              {/* Mobile: the recap inside the form card (#373); the desktop sidebar shows the same. */}
              <div className="lg:hidden bg-gray-50 rounded-xl p-3 mb-5">
                <SignupRecap
                  shifts={addedShifts}
                  requirePhone={event.requirePhone}
                  phoneGiven={form.phone.trim().length > 0}
                  commentGiven={form.comment.trim().length > 0}
                  answeredQuestions={visibleQuestions(formQuestions, answers).filter((q) => { const v = answers[q.id]; return Array.isArray(v) ? v.length > 0 : !!v && String(v).trim() !== "" }).map((q) => q.label)}
                  heldShifts={heldShifts}
                  timeZone={event.timeZone}
                  workload={event.workload}
                  birthDate={birthDateToSend(asksBirthDate, form.birthDate)}
                  variant="card"
                  eventOverlapsAllowed={event.overlapsAllowed}
                />
              </div>

              {/* Above the form (#1096): not a Tab stop between its fields. */}
              <p className="mb-4 text-sm"><DocMoreLink href={docHref(signUpGuide(kind))}>{tForm.rich("guide", { hidden })}</DocMoreLink></p>
              <form onSubmit={handleSubmit} onInvalidCapture={handleNativeInvalid} className="space-y-4">
                <p aria-hidden="true" className="text-xs text-gray-600">{tForm("requiredFields")}</p>
                {inSession && (
                  <p className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-700">{tForm(formQuestions.length > 0 ? "session.noteWithAnswers" : "session.note")}</p>
                )}
                {usedRemembered && myRegistrations.length === 0 && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-gray-50 border border-gray-200 px-3 py-2">
                    <p className="text-sm text-gray-700">{tForm("remembered.note")}</p>
                    <button
                      type="button"
                      onClick={forgetContact}
                      className="text-sm text-blue-700 underline underline-offset-2 rounded min-h-11 sm:min-h-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      {tForm("remembered.forget")}
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-firstname" className="block text-sm font-medium text-gray-700 mb-1">{tForm("firstName")}<RequiredMark /></label>
                    <input
                      id="reg-firstname"
                      type="text"
                      required
                      autoComplete="given-name"
                      value={form.firstName}
                      aria-invalid={invalidFields.has("firstName") || refusedField === "reg-firstname"}
                      aria-describedby={describedBy("reg-firstname")}
                      onInvalid={() => flagField("firstName", true)}
                      onChange={(e) => { setForm((f) => ({ ...f, firstName: e.target.value })); flagField("firstName", false); fieldChanged("reg-firstname") }}
                      className="w-full border border-gray-500 rounded-xl px-3 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    {nativeErrorLine("reg-firstname")}
                  </div>
                  <div>
                    <label htmlFor="reg-lastname" className="block text-sm font-medium text-gray-700 mb-1">{tForm("lastName")}<RequiredMark /></label>
                    <input
                      id="reg-lastname"
                      type="text"
                      required
                      autoComplete="family-name"
                      value={form.lastName}
                      aria-invalid={invalidFields.has("lastName") || refusedField === "reg-lastname"}
                      aria-describedby={describedBy("reg-lastname")}
                      onInvalid={() => flagField("lastName", true)}
                      onChange={(e) => { setForm((f) => ({ ...f, lastName: e.target.value })); flagField("lastName", false); fieldChanged("reg-lastname") }}
                      className="w-full border border-gray-500 rounded-xl px-3 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    {nativeErrorLine("reg-lastname")}
                  </div>
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-sm font-medium text-gray-700 mb-1">{tForm("email")}<RequiredMark /></label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    aria-describedby={describedBy("reg-email", inSession && "reg-email-hint")}
                    value={form.email}
                    aria-invalid={invalidFields.has("email") || refusedField === "reg-email"}
                    onInvalid={() => flagField("email", true)}
                    onChange={(e) => { setForm((f) => ({ ...f, email: e.target.value })); flagField("email", false); fieldChanged("reg-email") }}
                    className="w-full border border-gray-500 rounded-xl px-3 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                  {nativeErrorLine("reg-email")}
                  {inSession && <p id="reg-email-hint" className="text-xs text-gray-600 mt-1">{tForm("session.emailHint")}</p>}
                </div>
                <div>
                  <label htmlFor="reg-phone" className="block text-sm font-medium text-gray-700 mb-1">
                    {event?.requirePhone
                      ? <>{tForm("phone")}<RequiredMark /></>
                      : tForm.rich("phoneOptional", { optional })}
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required={event?.requirePhone ?? false}
                    autoComplete="tel"
                    maxLength={SIGNUP_PHONE_MAX}
                    value={form.phone}
                    aria-invalid={invalidFields.has("phone") || refusedField === "reg-phone"}
                    aria-describedby={describedBy("reg-phone")}
                    onInvalid={() => flagField("phone", true)}
                    onChange={(e) => { setForm((f) => ({ ...f, phone: e.target.value })); flagField("phone", false); fieldChanged("reg-phone") }}
                    className="w-full border border-gray-500 rounded-xl px-3 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                  {nativeErrorLine("reg-phone")}
                </div>
                {asksBirthDate && (
                  <div>
                    <label htmlFor="reg-birthdate" className="block text-sm font-medium text-gray-700 mb-1">{tForm("birthDate.label")}<RequiredMark /></label>
                    <input
                      id="reg-birthdate"
                      type="date"
                      required
                      autoComplete="bday"
                      aria-describedby={describedBy("reg-birthdate", "reg-birthdate-hint")}
                      aria-invalid={refusedField === "reg-birthdate" || nativeError?.field === "reg-birthdate"}
                      value={form.birthDate}
                      onChange={(e) => { setForm((f) => ({ ...f, birthDate: e.target.value })); fieldChanged("reg-birthdate") }}
                      className="w-full border border-gray-500 rounded-xl px-3 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    {nativeErrorLine("reg-birthdate")}
                    <p id="reg-birthdate-hint" className="text-xs text-gray-500 mt-1">
                      {birthDateText(ageGatedSelectedShifts, minorsProtected, tForm)}
                    </p>
                  </div>
                )}
                <SignupQuestions
                  questions={formQuestions}
                  answers={answers}
                  onChange={(qid, value) => {
                    setAnswers((a) => ({ ...a, [qid]: value }))
                    // A corrected field no longer says it is invalid.
                    setQuestionErrors((m) => { if (!m.has(qid)) return m; const n = new Map(m); n.delete(qid); return n })
                    // #962: the rows' refusals are re-checked at the next validation.
                    if (answerShiftErrors.size > 0) setAnswerShiftErrors(new Map())
                  }}
                  errors={questionErrors}
                  clearable={inSession}
                />
                <div>
                  <label htmlFor="reg-comment" className="block text-sm font-medium text-gray-700 mb-1">{tForm.rich("comment", { optional })}</label>
                  <textarea
                    id="reg-comment"
                    rows={2}
                    maxLength={SIGNUP_COMMENT_MAX}
                    value={form.comment}
                    aria-invalid={refusedField === "reg-comment"}
                    aria-describedby={describedBy("reg-comment")}
                    onChange={(e) => { setForm((f) => ({ ...f, comment: e.target.value })); fieldChanged("reg-comment") }}
                    className="w-full border border-gray-500 rounded-xl px-3 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500 resize-none"
                  />
                </div>
                {/* Shift roster (#1068): by name or « anonyme », to choose (none beforehand), above the
                    boxes to accept, never one of them. A minor's birth date replaces it with a
                    sentence (not a live region: it changes while typing in the date field). */}
                {rosterBox === "choice" && (
                  <RosterVisibilityChoice
                    id="reg-visibility"
                    value={rosterVisibility}
                    onChange={(v) => { setRosterVisibility(v); fieldChanged("reg-visibility-name") }}
                    displayName={form.firstName.trim() && form.lastName.trim() ? rosterDisplayName(form.firstName, form.lastName) : null}
                    docHref={ROSTER_DOC_LINKS.signup}
                    error={nativeError?.field === "reg-visibility-name" ? nativeError.message : null}
                    required
                  />
                )}
                {rosterBox === "minor" && <p className="text-sm text-gray-600">{tFields("visibility.minor", { word })}</p>}
                {/* No convention asked (#1468): only the data consent remains, and no modal is reachable. */}
                {conventionAsked && (
                  // Not one <label> around it all: the button inside would take the sentence as its
                  // name (VoiceOver read « J'ai lu et j'accepte la . , bouton »). The box is named by
                  // the whole sentence, the label keeps its words clickable, the button its own name.
                  <div data-charter-row className="flex items-start gap-3">
                    <input
                      id="reg-charter"
                      type="checkbox"
                      checked={charterAccepted}
                      aria-labelledby="reg-charter-text"
                      aria-invalid={invalidCheckbox === "charter" || undefined}
                      aria-describedby={invalidCheckbox === "charter" ? (failure ? "signup-failure" : error ? "signup-error" : undefined) : undefined}
                      onChange={(e) => { setCharterAccepted(e.target.checked); if (e.target.checked && invalidCheckbox === "charter") setInvalidCheckbox(null) }}
                      className="mt-0.5 h-4 w-4 rounded border-gray-500 text-blue-600 cursor-pointer"
                    />
                    <span id="reg-charter-text" className="text-sm text-gray-600">
                      {tForm.rich("convention.accept", {
                        label: (text) => <label htmlFor="reg-charter" className="cursor-pointer">{text}</label>,
                        button: (text) => (
                          <button
                            ref={charterTriggerRef}
                            type="button"
                            // Same WebKit fallback to <main> as for the ✕: ModalShell restores its opener.
                            onClick={() => setShowCharter(true)}
                            className="text-blue-600 underline underline-offset-2 hover:text-blue-800"
                          >
                            {text}
                          </button>
                        ),
                      })}
                      {/* Hidden from assistive technology (#1719): VoiceOver read it as an item of its own. */}
                      <span aria-hidden="true">.</span>
                    </span>
                  </div>
                )}

                {/* « Venir chaque mardi » (#1921): optional, after the charter and before the
                    required consent, so it never reads as one of the required boxes. */}
                <SignupSeriesOption
                  choices={seriesChoices}
                  confirmByEmail={seriesNeedsEmail}
                  checked={seriesChecked}
                  onChange={(key, on) => setSeriesChecked((prev) => { const next = new Set(prev); if (on) next.add(key); else next.delete(key); return next })}
                />

                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    id="reg-consent"
                    type="checkbox"
                    checked={form.consent}
                    aria-invalid={invalidCheckbox === "consent" || undefined}
                    aria-describedby={invalidCheckbox === "consent" && error ? "signup-error" : undefined}
                    onChange={(e) => { const checked = e.target.checked; setForm((f) => ({ ...f, consent: checked })); if (checked && invalidCheckbox === "consent") setInvalidCheckbox(null) }}
                    className="mt-0.5 h-4 w-4 rounded border-gray-500 text-blue-600"
                  />
                  <span className="text-sm text-gray-600">
                    {tForm("consent", { word })}
                  </span>
                </label>
                {/* Outside the label, so the checkbox name stays the sentence; a new tab, so the form is kept (#706). */}
                <p className="pl-7 -mt-2 text-sm">
                  <Link href={privacyHref} target="_blank" className="text-blue-600 underline underline-offset-2 hover:text-blue-800 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                    {tForm.rich("privacy", { hidden })}
                  </Link>
                </p>

                {error && (
                  <div key={refusals} id="signup-error" role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}
                {failure && (
                  // Focused when it appears: the submit button lost the focus while the request ran.
                  <div id="signup-failure" ref={failureRef} tabIndex={-1} role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-800 space-y-1 focus:outline-none">
                    <p className="font-semibold">{failure.title}</p>
                    <p lang={failure.french ? frenchLang(locale) : undefined}>{failure.message}</p>
                    <p className="text-red-700">{failure.hint}</p>
                    {(failure.kind === "conflict" || failure.kind === "duplicate") && (
                      <button type="button" onClick={() => { setFailure(null); stepFocus.current = "select"; setStep("select") }} className="mt-1 text-sm font-medium text-red-800 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700">
                        {tForm("backToSchedule")}
                      </button>
                    )}
                  </div>
                )}

                {workloadBlocked && <p id="signup-workload-blocked" className="sr-only">{tForm("workloadBlocked")}</p>}
                <button
                  ref={submitButtonRef}
                  type="submit"
                  aria-disabled={submitting || undefined}
                  aria-describedby={workloadBlocked ? "signup-workload-blocked" : allowedOverlapShown ? "signup-recap-allowed-overlaps" : undefined}
                  className={`w-full bg-blue-600 text-white rounded-2xl py-4 text-base font-semibold hover:bg-blue-700 motion-safe:active:scale-[0.98] transition-all ${submitting ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  {submitting ? tForm("sending") : preview ? "Voir la confirmation (aperçu)" : tForm("confirm")}
                </button>
              </form>
            </div>

          </div>
        )}
      </ContentLandmark>

      {conventionAsked && showCharter && (
        <ModalShell
          title={tForm("convention.title")}
          closeLabel={tForm("convention.close")}
          onClose={closeCharter}
          closeOnBackdrop={false}
          panelClassName="max-w-lg"
        >
          <div className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
            {resolveCharterText(event.volunteerCharter, event.hasOrgInsurance)}
          </div>
          <div className="pt-4 mt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => { setCharterAccepted(true); closeCharter() }}
              className="w-full bg-blue-600 text-white rounded-xl py-2.5 text-sm font-medium hover:bg-blue-700 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {tForm("convention.confirm")}
            </button>
          </div>
        </ModalShell>
      )}

      {pendingCancel && (
        <WithdrawDialog
          status={pendingCancel.status}
          label={pendingCancel.label}
          shift={pendingCancel.when}
          busy={withdrawing}
          error={withdrawError}
          message={withdrawMessage}
          onMessageChange={setWithdrawMessage}
          onConfirm={withdraw}
          onKeep={keepRegistration}
          confirmRef={withdrawConfirmRef}
          keepRef={withdrawKeepRef}
          closed={myRegistrations.find((r) => r.token === pendingCancel.token)?.cancellable === false}
        />
      )}

      {/* Always mounted, outside the steps: the result of a withdrawal. The role limit has its own. */}
      <p id="action-notice" role="status" className="sr-only">{actionNotice}</p>

      {/* Below lg the fixed « Continuer » bar covers the bottom of the page: room under the
          footer so a focused footer link is never hidden behind it (WCAG 2.4.11). */}
      <div className={`px-4 ${fixedMobileCta ? "pb-28 lg:pb-0" : ""}`}>
        <PublicFooter variant={embed ? "embed" : "event"} site={footerSite} texts={footerTexts} />
      </div>
    </div>
  )
  return <TeamNameProvider value={event?.organizationName}><RegistrantWordProvider value={word}>{embed ? <EmbedFrame>{page}</EmbedFrame> : page}</RegistrantWordProvider></TeamNameProvider>
}

/**
 * The page content after the header: the skip link's target on the public page. In the admin
 * preview it is a plain <div>, the admin layout's <main id="main"> already wrapping the page.
 * The header (title, session) stays a banner outside it, the dialogs and the footer after it.
 */
// The pressed look of « Frise » / « Liste »; with the width unknown, the page's own media query
// decides (#1407), through the two custom classes below.
const SHIFT_VIEW_BUTTON_LOOK: Record<ShiftViewButtonLook, string> = {
  on: "bg-gray-900 text-white",
  off: "text-gray-700 hover:bg-gray-50",
  "on-when-wide": "event-shift-look-wide",
  "on-when-narrow": "event-shift-look-narrow",
}

/**
 * The one media query that shows the right view before the width is read (#1407): the two view
 * wrappers and the toggle's pressed look share this event's breakpoint, so nothing moves once the
 * script knows the width. The only interpolated value is `from`, a computed number.
 */
function shiftViewBreakpointCss(from: number): string {
  return [
    // The rotate sentence's line: rendered only while the list is (or may be) the view shown, and
    // shown only below the breakpoint, on a touch device held upright. A narrow desktop window, a
    // phone turned sideways, or a timeline shown at every width keep no blank line. The later
    // min-width block overrides this one above the breakpoint.
    ".event-shift-rotate-narrow{display:none}",
    "@media (pointer:coarse) and (orientation:portrait){.event-shift-rotate-narrow{display:block}}",
    // Below the breakpoint: the timeline wrapper is hidden, the list wrapper is the block; the
    // « Liste » button is pressed-looking, « Frise » is not.
    ".event-shift-view-wide{display:none}",
    ".event-shift-look-wide{color:#374151}",
    ".event-shift-look-narrow{background-color:#111827;color:#fff}",
    "@media (hover:hover){.event-shift-look-wide:hover{background-color:#f9fafb}.event-shift-look-narrow:hover{background-color:#111827}}",
    // From the breakpoint up: the list wrapper goes, the timeline wrapper takes over, the pressed
    // look swaps, and the rotate sentence's reserved line goes with the list.
    `@media (min-width:${from}px){`,
    ".event-shift-view-narrow{display:none}",
    ".event-shift-view-wide{display:block}",
    ".event-shift-rotate-narrow{display:none}",
    ".event-shift-look-wide{background-color:#111827;color:#fff}",
    ".event-shift-look-narrow{background-color:transparent;color:#374151}",
    ".event-shift-look-wide:hover{background-color:#111827}",
    ".event-shift-look-narrow:hover{background-color:#f9fafb}",
    "}",
  ].join("\n")
}

/** The `window.screen` long side, live (rotation), never the viewport's height. */
function useScreenLongSide(): number | null {
  const [longSide, setLongSide] = useState<number | null>(null)
  useEffect(() => {
    const read = () => {
      const side = Math.max(window.screen?.width ?? 0, window.screen?.height ?? 0)
      setLongSide(side > 0 ? side : null)
    }
    read()
    window.addEventListener("resize", read)
    window.addEventListener("orientationchange", read)
    const orientation = window.screen?.orientation
    orientation?.addEventListener?.("change", read)
    return () => {
      window.removeEventListener("resize", read)
      window.removeEventListener("orientationchange", read)
      orientation?.removeEventListener?.("change", read)
    }
  }, [])
  return longSide
}

/**
 * The client width of the element a callback ref is given, measured after hydration. `null` until
 * it is known: a caller that must not render before measuring keeps it out of the server HTML.
 * A callback ref, not an observer created once: the measured column is unmounted on the sign-up
 * form and mounted again on the way back, so the observer must follow the node it is given and
 * disconnect from the old one.
 */
function useElementWidth<T extends HTMLElement>(enabled: boolean): [(node: T | null) => void, number | null] {
  const [width, setWidth] = useState<number | null>(null)
  const disconnect = useRef<(() => void) | null>(null)
  const ref = useCallback((node: T | null) => {
    disconnect.current?.()
    disconnect.current = null
    if (!node) {
      setWidth(null)
      return
    }
    const read = () => setWidth(node.clientWidth > 0 ? node.clientWidth : null)
    read()
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", read)
      disconnect.current = () => window.removeEventListener("resize", read)
      return
    }
    const observer = new ResizeObserver(read)
    observer.observe(node)
    disconnect.current = () => observer.disconnect()
  }, [])
  // Unmounted: never keep observing a detached node.
  useEffect(() => () => {
    disconnect.current?.()
    disconnect.current = null
  }, [])
  return [ref, enabled ? width : null]
}

/** A small picture of each view (#1407): bars across a line of time, or rows one under another. */
function ShiftViewIcon({ view }: { view: ShiftView }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      {view === "frise" ? (
        // `shift-view-bars`: the one-time hint draws these three bars in, from the left (part C).
        <g className="shift-view-bars">
          <path d="M2 4h6" pathLength={1} />
          <path d="M6 8h7" pathLength={1} />
          <path d="M4 12h5" pathLength={1} />
        </g>
      ) : (
        <>
          <path d="M2 4h.01M2 8h.01M2 12h.01" strokeWidth="2.5" />
          <path d="M5.5 4H14M5.5 8H14M5.5 12H14" />
        </>
      )}
    </svg>
  )
}

function ContentLandmark({ preview, className, children }: { preview: boolean; className: string; children: React.ReactNode }) {
  if (preview) return <div className={className}>{children}</div>
  return (
    // Named by the event title (in the banner above): « Aller au contenu » lands on « <title>, main ».
    <main id={MAIN_CONTENT_ID} tabIndex={-1} aria-labelledby="event-title" className={`${className} focus:outline-none`}>
      {children}
    </main>
  )
}
