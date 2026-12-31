"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { TeamNameProvider } from "@/components/public/TeamNameContext"
import { Fragment, useLayoutEffect, useState } from "react"
import Link from "next/link"
import { createTranslator, useLocale, useMessages, useTranslations } from "next-intl"
import type { Messages } from "@/i18n/messages"
import { frenchLang } from "@/i18n/locales"
import { replyText } from "@/i18n/reply"
import OrgPageFooter from "@/components/OrgPageFooter"
import CalendarSubscribeCard from "@/components/public/CalendarSubscribeCard"
import AbsenceSection from "@/components/public/AbsenceSection"
import type { AbsenceLine } from "@/lib/volunteer-absence-copy"
import { calendarCard } from "@/lib/calendar-card-copy"
import { fmtRange } from "@/lib/gantt-utils"
import { dayLabelWithYear, spokenTimeRange, type TimeTexts } from "@/lib/spoken-time"
import { cancelUntil, withdrawDoneText, withdrawFailureText, withdrawKind, withdrawWhen, type WithdrawFailure, type WithdrawTexts } from "@/lib/withdraw-texts"
import type { SelfCancelReason } from "@/lib/cancel-deadline"
import { offerDeadlineText, orgStatusText } from "@/lib/registration-state-texts"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, type FocusCandidate } from "@/lib/focus-return"
import type { OrgPageData, OrgPageRegistration } from "@/lib/org-personal-page"
import { orgPersonalEventPath } from "@/lib/org-link-paths"

type Props = { token: string; data: OrgPageData; /** For the registrations of an activity (#2049), when there is one: the page lists events of both kinds. */ activityWithdrawal?: Messages["withdrawal"] }

const cardId = (registrationId: string) => `org-registration-${registrationId}`
const triggerId = (registrationId: string) => `org-cancel-${registrationId}`
const closedId = (registrationId: string) => `org-cancel-closed-${registrationId}`
const deadlineId = (registrationId: string) => `org-cancel-until-${registrationId}`
const viewId = (registrationId: string) => `org-view-${registrationId}`
const byId = (id: string) => () => document.getElementById(id)

const lowerFirst = (s: string) => `${s.charAt(0).toLowerCase()}${s.slice(1)}`

/** The visible role and the one the accessible names use: never two different fields (#1429). */
function roleOf(reg: OrgPageRegistration): string {
  return reg.shift.roleName || reg.shift.label
}

/** The date as a screen reader reads it, from the calendar day stored at midnight UTC. */
function dateLabel(date: string): string {
  return dayLabelWithYear(date.slice(0, 10))
}

function timeLabel(reg: OrgPageRegistration): string {
  return fmtRange(reg.shift.startTime, reg.shift.endTime)
}

function spokenTime(tCommon: TimeTexts, reg: OrgPageRegistration): string {
  return spokenTimeRange(tCommon, reg.shift.startTime, reg.shift.endTime)
}

/** One line of the absence preview (#1923): date, time in words, event, poste, and the state when it is not a place. */
function absenceLine(tCommon: TimeTexts, reg: OrgPageRegistration, t: Parameters<typeof orgStatusText>[1]): AbsenceLine {
  return { date: dateLabel(reg.shift.date), details: [spokenTime(tCommon, reg), reg.event.title, roleOf(reg)], status: reg.status === "active" ? null : orgStatusText(reg, t, true) }
}

/**
 * Organisation-wide personal page (#1429, lot A): the next confirmed shift first, then every
 * upcoming registration of this volunteer in this organisation, in date order. Each shift can be
 * withdrawn through the same rules as its event page; the organisation token never exposes
 * another token to the browser.
 *
 * Accessible names use the spoken time (« de 10h à 12h »), never the en dash of `fmtRange`; the
 * confirmation says the shift, its date, its time and the event in one sentence; and the page's
 * status region is screen-reader-only while a short visible answer takes the removed card's place.
 */
export default function OrgPersonalPage({ token, data, activityWithdrawal }: Props) {
  const messages = useMessages()
  const footerTexts = messages.footer
  /** On what the association wrote, and on the sentences of the server. */
  const locale = useLocale()
  const ownLang = frenchLang(locale)
  const t = useTranslations("orgPage")
  const tReplies = useTranslations("replies")
  const tWithdraw = useTranslations("withdrawal")
  const tWithdrawActivity: WithdrawTexts = createTranslator({ locale, messages: { withdrawal: activityWithdrawal ?? messages.withdrawal }, namespace: "withdrawal" })
  const tCalendar = useTranslations("calendar")
  const tCommon = useTranslations("common")
  const [registrations, setRegistrations] = useState(data.registrations)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [refusals, setRefusals] = useState<Record<string, { text: string; reason: SelfCancelReason }>>({})
  /** Why the last withdrawal of a shift failed, shown and voiced under its card. */
  const [withdrawErrors, setWithdrawErrors] = useState<Record<string, string>>({})
  const [statusText, setStatusText] = useState("")
  /** The short visible answer, at the index the removed card occupied. */
  const [removedNotice, setRemovedNotice] = useState<{ text: string; index: number } | null>(null)
  const [renewing, setRenewing] = useState(false)
  const [renewed, setRenewed] = useState(false)
  /** Whether the calendar card was displayed when the link was renewed: its feed is now revoked. */
  const [renewedWithCalendar, setRenewedWithCalendar] = useState(false)
  const [renewMessage, setRenewMessage] = useState<string | null>(null)
  const [renewFailed, setRenewFailed] = useState(false)
  /** The refusal is a sentence of the server: French. */
  const [frenchRefusal, setFrenchRefusal] = useState(false)
  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; regionId: string; after?: () => void; elsewhere?: () => void } | null>(null)

  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    const inRegion = !active || active === document.body || active.matches("main, [role=main]") || !!document.getElementById(focusRequest.regionId)?.contains(active)
    if (inRegion) focusFirstAvailable(focusRequest.candidates)
    else focusRequest.elsewhere?.()
    focusRequest.after?.()
  }, [focusRequest])

  // Recomputed from the remaining rows: cancelling the highlighted shift moves the card to the
  // next confirmed one, never back to an empty highlight while confirmed shifts remain.
  const next = registrations.find((r) => r.status === "active") ?? null
  const all = registrations
  const empty = all.length === 0
  // One request at a time: a renewal ends the link a withdrawal or an absence is using, and would
  // hide its failure.
  const [absenceBusy, setAbsenceBusy] = useState(false)
  const lockedHere = cancellingId !== null || renewing
  const locked = lockedHere || absenceBusy
  // « Mon calendrier » (#1429, lot C): one subscription for every confirmed shift of the
  // organisation, shown only while the link's feed is still the current one.
  const calendar = !renewed && data.calendarFeed
    ? calendarCard(registrations, data.calendarFeed, data.calendarFeed.download, { alwaysDownload: true })
    : null

  function openConfirm(reg: OrgPageRegistration) {
    if (locked || renewed) return
    setWithdrawErrors((prev) => ({ ...prev, [reg.id]: "" }))
    setPendingId(reg.id)
    setFocusRequest({ candidates: [byId(`org-keep-${reg.id}`), byId(triggerId(reg.id))], regionId: cardId(reg.id) })
  }

  function keep(reg: OrgPageRegistration) {
    if (cancellingId) return
    setPendingId(null)
    setFocusRequest({ candidates: [byId(triggerId(reg.id)), byId(viewId(reg.id)), byId("org-list-title"), byId("org-empty-title")], regionId: cardId(reg.id) })
  }

  async function withdraw(reg: OrgPageRegistration) {
    if (locked || renewed) return
    const index = all.findIndex((r) => r.id === reg.id)
    const after = all[index + 1]?.id
    const before = all[index - 1]?.id
    setCancellingId(reg.id)
    let failure: WithdrawFailure | null = null
    try {
      const res = await fetch(`/api/public/mes-inscriptions/${encodeURIComponent(token)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: reg.id }),
      })
      if (!res.ok) {
        const body = res.status === 409 ? await res.json().catch(() => null) : null
        failure = { status: res.status, error: typeof body?.error === "string" ? body.error : undefined, reason: body?.reason }
      }
    } catch {
      failure = { network: true }
    }
    setCancellingId(null)
    setPendingId(null)

    if (failure?.status === 409) {
      const reason: SelfCancelReason = failure.reason ?? "deadline"
      const text = withdrawFailureText(failure, reg.event.kind === "activite" ? tWithdrawActivity : tWithdraw, data.organization.name)
      setRefusals((prev) => ({ ...prev, [reg.id]: { text, reason } }))
      setFocusRequest({
        candidates: [byId(closedId(reg.id)), byId("org-list-title"), byId("org-empty-title")],
        regionId: cardId(reg.id),
        // The person has moved on: the focus stays there, so the refusal is said instead of read.
        elsewhere: () => announce(setStatusText, text),
      })
      return
    }
    if (failure) {
      const text = withdrawFailureText(failure, reg.event.kind === "activite" ? tWithdrawActivity : tWithdraw, data.organization.name)
      // The alert is filled once focus is back on the trigger, so it is not cut off by the move.
      setFocusRequest({
        candidates: [byId(triggerId(reg.id)), byId(viewId(reg.id)), byId("org-list-title"), byId("org-empty-title")],
        regionId: cardId(reg.id),
        after: () => announce((said) => setWithdrawErrors((prev) => ({ ...prev, [reg.id]: said })), text),
      })
      return
    }

    const text = withdrawDoneText(reg.status, { ...reg.shift, label: roleOf(reg) }, tWithdraw, reg.event.title)
    setRemovedNotice({ text, index })
    setRegistrations((rows) => rows.filter((r) => r.id !== reg.id))
    // The neighbours first (their cancel button, then their event link), recorded before the list
    // changes; the headings are the last resort.
    setFocusRequest({
      candidates: [
        after ? byId(triggerId(after)) : null,
        after ? byId(viewId(after)) : null,
        before ? byId(triggerId(before)) : null,
        before ? byId(viewId(before)) : null,
        byId("org-list-title"),
        byId("org-empty-title"),
      ].filter((c): c is () => HTMLElement | null => !!c),
      regionId: cardId(reg.id),
    })
    announce(setStatusText, text)
  }

  async function renew() {
    if (locked || renewed) return
    // Read before the state update: the card and its feed disappear once the link is renewed.
    const hadCalendar = calendar !== null
    setRenewing(true)
    setRenewMessage(null)
    setRenewFailed(false)
    setFrenchRefusal(false)
    try {
      const res = await fetch(`/api/public/mes-inscriptions/${encodeURIComponent(token)}/renouveler`, { method: "POST" })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        const text = hadCalendar ? `${t("link.renewed")} ${tCalendar("renewed")}` : t("link.renewed")
        // What only worked with the old link goes away (calendar card, shift and absence actions): a
        // focus on it goes to the title of the absences or of the page. The result is said after that
        // move, which could cut it off.
        const held = document.activeElement
        const inAbsences = !!document.getElementById("org-absence")?.contains(held)
        const titleId = inAbsences ? "org-absence-title" : "org-page-title"
        setFocusRequest({
          candidates: [() => (held?.isConnected ? null : document.getElementById(titleId))],
          regionId: inAbsences ? "org-absence" : titleId,
          after: () => announce(setRenewMessage, text),
        })
        setRenewed(true)
        setRenewedWithCalendar(hadCalendar)
        setPendingId(null)
      } else {
        setRenewFailed(true)
        const said = replyText(body, tReplies)
        setFrenchRefusal(!!said?.french)
        setRenewMessage(said?.text ?? t("link.failed"))
      }
    } catch {
      setRenewFailed(true)
      setRenewMessage(t("link.offline"))
    } finally {
      setRenewing(false)
    }
  }

  const removedNoticeView = removedNotice && (
    <li className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-900">
      {removedNotice.text}
    </li>
  )

  return (
    <TeamNameProvider value={data.organization.name}>
      <main className="min-h-screen bg-gray-50 px-4 py-8 wrap-anywhere">
        <div className="max-w-xl mx-auto space-y-5">
          <header>
            <p lang={ownLang} className="text-sm text-gray-600">{data.organization.name}</p>
            <h1 id="org-page-title" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
            <p className="text-sm text-gray-700 mt-1">{data.volunteer.firstName} {data.volunteer.lastName}</p>
          </header>

          {/* The result is voiced once; the visible answer sits where the removed card was. */}
          <p id="org-status" role="status" className="sr-only">{statusText}</p>

          {renewed && (
            <p className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
              {t("link.old")}
              {renewedWithCalendar && <>{" "}{tCalendar("renewed")}</>}
            </p>
          )}

          <section aria-labelledby="org-next-title" className="bg-white rounded-xl border border-gray-200 p-4">
            <h2 id="org-next-title" className="text-sm font-semibold text-gray-900">{t("next.title")}</h2>
            {next ? (
              <ShiftSummary
                key={next.id}
                reg={next}
                token={token}
                renewed={renewed}
                timeZone={data.timeZone}
                contactEmail={data.contactEmail}
                refusal={refusals[next.id]}
                next
                idSuffix="-next"
                showClosed={false}
              />
            ) : (
              <p className="text-sm text-gray-700 mt-2">{t("next.none")}</p>
            )}
          </section>

          {calendar && (
            <CalendarSubscribeCard {...calendar} organizationName={data.organization.name} />
          )}

          {empty ? (
            <section aria-labelledby="org-empty-title" className="bg-white rounded-xl border border-gray-200 p-4">
              <h2 id="org-empty-title" tabIndex={-1} className="text-lg font-bold text-gray-900 focus:outline-none">{t("empty.title")}</h2>
              {removedNotice && <p className="mt-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">{removedNotice.text}</p>}
              <p className="text-sm text-gray-700 mt-2">
                {t("empty.text", { organization: data.organization.name })}
              </p>
              <Link href={data.orgHomeUrl} className="mt-3 inline-flex items-center min-h-11 text-sm font-medium text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                {t("empty.events")}
              </Link>
            </section>
          ) : (
            <section aria-labelledby="org-list-title" className="bg-white rounded-xl border border-gray-200 p-4">
              <h2 id="org-list-title" tabIndex={-1} className="text-lg font-bold text-gray-900 focus:outline-none">{t("list.title")}</h2>
              {/* A way to the absences, which replace many « Annuler » at once (critique F5): a link
                  that moves the focus to their heading, never one that opens the form. */}
              {!renewed && <p className="text-sm text-gray-700 mt-1">
                {t.rich("list.away", { link: (label) => <a
                  href="#org-absence"
                  onClick={(e) => {
                    const title = document.getElementById("org-absence-title")
                    if (!title) return
                    e.preventDefault()
                    title.focus()
                  }}
                  className="inline-block py-0.5 font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {label}
                </a> })}
              </p>}
              <ul role="list" className="mt-3 space-y-3">
                {all.map((reg, index) => (
                  <Fragment key={reg.id}>
                    {removedNotice?.index === index && removedNoticeView}
                    <li id={cardId(reg.id)} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                      <ShiftSummary
                        reg={reg}
                        token={token}
                        renewed={renewed}
                        timeZone={data.timeZone}
                        contactEmail={data.contactEmail}
                        pending={pendingId === reg.id}
                        cancelling={cancellingId === reg.id}
                        locked={locked}
                        refusal={refusals[reg.id]}
                        error={renewed ? undefined : withdrawErrors[reg.id]}
                        onAsk={() => openConfirm(reg)}
                        onKeep={() => keep(reg)}
                        onWithdraw={() => withdraw(reg)}
                      />
                    </li>
                  </Fragment>
                ))}
                {removedNotice && removedNotice.index >= all.length && removedNoticeView}
              </ul>
            </section>
          )}

          <AbsenceSection
            token={token}
            today={data.today}
            initialAbsences={data.absences}
            registrations={registrations}
            line={(reg) => absenceLine(tCommon, reg, t)}
            hasSeries={data.hasSeries}
            renewed={renewed}
            locked={lockedHere}
            onBusy={setAbsenceBusy}
            contactEmail={data.contactEmail}
            onCancelled={(ids) => {
              if (ids.length === 0) return
              const gone = new Set(ids)
              setRemovedNotice(null)
              // The confirmation open on another shift stays.
              setPendingId((id) => (id && gone.has(id) ? null : id))
              setRegistrations((rows) => rows.filter((r) => !gone.has(r.id)))
            }}
          />

          <section aria-labelledby="org-renew-title" className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
            <h2 id="org-renew-title" className="text-sm font-semibold text-gray-900">{t("link.title")}</h2>
            <p className="text-sm text-gray-700">{t("link.scope", { organization: data.organization.name })}</p>
            <button
              type="button"
              onClick={renew}
              aria-disabled={locked || renewed || undefined}
              aria-busy={renewing || undefined}
              className="inline-flex items-center min-h-11 text-sm font-medium text-blue-700 border border-blue-600 rounded-lg px-3 py-1.5 hover:bg-blue-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {renewing ? t("link.renewing") : t("link.renew")}
            </button>
            <p role="status" aria-live="polite" lang={frenchRefusal ? ownLang : undefined} className={`text-sm ${renewFailed ? "text-red-800" : "text-gray-700"}`}>{renewing ? <span className="sr-only">{t("link.renewing")}</span> : renewMessage}</p>
          </section>

          <p className="text-sm">
            <Link href={data.orgHomeUrl} className="inline-flex items-center min-h-11 text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              {t("home")}
            </Link>
          </p>
        </div>
      </main>
      <div className="px-4"><OrgPageFooter texts={footerTexts} /></div>
    </TeamNameProvider>
  )
}

function ShiftSummary({
  reg,
  token,
  renewed,
  timeZone,
  contactEmail,
  next = false,
  idSuffix = "",
  showClosed = true,
  pending = false,
  cancelling = false,
  locked = false,
  refusal,
  error,
  onAsk,
  onKeep,
  onWithdraw,
}: {
  reg: OrgPageRegistration
  token: string
  renewed: boolean
  timeZone: string
  contactEmail?: string | null
  next?: boolean
  /** « -next » for the highlighted card, so its ids never collide with the list's copy. */
  idSuffix?: string
  /** Whether this card shows the refusal/closed group. The next-shift preview leaves it to the list. */
  showClosed?: boolean
  pending?: boolean
  cancelling?: boolean
  /** A withdrawal or the renewal of the link is on its way: no other can start. */
  locked?: boolean
  refusal?: { text: string; reason: SelfCancelReason }
  /** Why the last withdrawal failed: nothing was cancelled, the card stays. */
  error?: string
  onAsk?: () => void
  onKeep?: () => void
  onWithdraw?: () => void
}) {
  const role = roleOf(reg)
  const t = useTranslations("withdrawal")
  const tPage = useTranslations("orgPage")
  const tState = useTranslations("registrationState")
  const ownLang = frenchLang(useLocale())
  const kind = withdrawKind(reg.status)
  const date = dateLabel(reg.shift.date)
  const spokenDate = lowerFirst(date)
  const { time } = withdrawWhen(reg.shift, t)
  const timeVisible = timeLabel(reg)
  const withdrawn = { shift: role, day: spokenDate, time, event: reg.event.title }
  const closed = reg.selfCancel.allowed === false || !!refusal
  const closedReason: SelfCancelReason | null = refusal?.reason ?? (reg.selfCancel.allowed === false ? reg.selfCancel.reason : null)
  const deadline = !closed && reg.selfCancel.allowed && reg.selfCancel.deadline ? cancelUntil(new Date(reg.selfCancel.deadline), timeZone, t) : null
  const offer = reg.status === "offered" ? offerDeadlineText(reg.waitingExpiresAt, timeZone, tState) : null

  const triggerElementId = `${triggerId(reg.id)}${idSuffix}`
  const closedElementId = `${closedId(reg.id)}${idSuffix}`
  const deadlineElementId = `${deadlineId(reg.id)}${idSuffix}`
  const viewElementId = `${viewId(reg.id)}${idSuffix}`
  const keepElementId = `org-keep-${reg.id}${idSuffix}`
  const confirmElementId = `org-confirm-${reg.id}${idSuffix}`
  const untilElementId = `${deadlineElementId}-until`

  return (
    <>
      {next ? (
        <p className="text-lg font-semibold text-gray-900 mt-1">{date}</p>
      ) : (
        <h3 className="text-base font-semibold text-gray-900 mt-1">{date}<span className="sr-only">, {time}</span></h3>
      )}
      <p className="text-sm font-medium text-gray-900">{timeVisible}</p>
      <p lang={ownLang} className="text-sm text-gray-900 mt-1 break-words">{reg.event.title}</p>
      <p lang={ownLang} className="text-sm text-gray-600 break-words">{role}</p>
      <p className="mt-1">
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${reg.statusClass}`}>{orgStatusText(reg, tPage)}</span>
      </p>
      {reg.outsideVolunteering && <p className="text-xs text-gray-700 mt-1">{tState("outsideVolunteering")}</p>}
      {offer && <p className="text-xs text-amber-900 mt-1">{offer}</p>}
      {deadline && <p id={untilElementId} className="text-xs text-gray-700 mt-1">{deadline}</p>}

      {!renewed && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {!closed && onAsk && (
            <button
              id={triggerElementId}
              type="button"
              onClick={onAsk}
              aria-label={t(`${kind}.nameForEvent`, withdrawn)}
              aria-describedby={deadline ? untilElementId : undefined}
              aria-expanded={pending}
              aria-controls={pending ? confirmElementId : undefined}
              aria-disabled={locked || undefined}
              className="inline-flex items-center min-h-11 text-xs text-left text-red-700 border border-red-300 rounded-lg px-3 py-1.5 hover:bg-red-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            >
              {t(`${kind}.button`)}
            </button>
          )}
          <a
            id={viewElementId}
            href={orgPersonalEventPath(token, reg.event.id)}
            className="inline-flex items-center min-h-11 text-sm font-medium text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {tPage.rich("view", { event: reg.event.title, day: spokenDate, time, more: (text) => <span className="sr-only">{text}</span> })}
          </a>
        </div>
      )}

      {closed && showClosed && (
        <div id={closedElementId} role="group" aria-labelledby={`${closedElementId}-title`} tabIndex={-1} className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-800 focus:outline-none">
          <p id={`${closedElementId}-title`} className="font-medium">{refusal?.text ?? t(`closed.${reg.selfCancel.allowed === false ? reg.selfCancel.reason : "deadline"}`)}</p>
          {contactEmail && closedReason && closedReason !== "ended" && (
            <>
              <p className="mt-1">{t("contacts.intro")}</p>
              <p className="mt-0.5">
                {t.rich("contacts.email", {
                  text: contactEmail,
                  value: (email) => <a href={`mailto:${contactEmail}`} className="font-medium text-blue-700 underline underline-offset-2 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{email}</a>,
                })}
              </p>
            </>
          )}
        </div>
      )}

      {/* Always mounted, so that its text is voiced when it arrives. */}
      {onAsk && <p role="alert" className={error ? "mt-2 text-xs text-red-800" : "sr-only"}>{error ?? ""}</p>}

      {pending && (
        <div
          id={confirmElementId}
          role="alertdialog"
          aria-labelledby={`org-confirm-title-${reg.id}${idSuffix}`}
          aria-describedby={`org-confirm-desc-${reg.id}${idSuffix}`}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onKeep?.() } }}
          className="mt-3 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2"
        >
          <p id={`org-confirm-title-${reg.id}${idSuffix}`} className="text-sm font-medium text-red-800">{t(`${kind}.title`)}</p>
          <p id={`org-confirm-desc-${reg.id}${idSuffix}`} className="text-xs text-red-800">
            {t.rich(`${kind}.textForEvent`, { ...withdrawn, strong: (name) => <strong>{name}</strong> })}
          </p>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onWithdraw}
              aria-disabled={locked || undefined}
              aria-busy={cancelling || undefined}
              className="flex-1 inline-flex items-center justify-center min-h-11 bg-red-700 text-white rounded-lg py-1.5 text-xs font-medium hover:bg-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            >
              {t(`${kind}.confirm`)}
            </button>
            <button
              id={keepElementId}
              type="button"
              onClick={onKeep}
              aria-disabled={cancelling || undefined}
              className="flex-1 inline-flex items-center justify-center min-h-11 border border-gray-300 text-gray-700 rounded-lg py-1.5 text-xs font-medium hover:bg-gray-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {t("keep")}
            </button>
          </div>
          {/* Visible only, as on /my: the result is what is announced, once. */}
          {cancelling && <p className="text-xs text-red-800">{t("sending")}</p>}
        </div>
      )}
    </>
  )
}
