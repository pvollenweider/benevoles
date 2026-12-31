"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { teamNameOf } from "@/lib/team-name"
import { useEffect, useRef, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import French from "@/i18n/French"
import { shiftHours } from "@/i18n/format"
import { frenchLang } from "@/i18n/locales"
import { refusalOf, type Refusal } from "@/i18n/refusal"
import { dayLabel } from "@/lib/spoken-time"
import { confirmRefusedState, type ConfirmationIdentity, type SignupConfirmationPageState } from "@/lib/signup-confirmation"

export type SignupConfirmationDetails = {
  eventTitle: string
  eventSlug: string
  organizationName: string
  firstShifts: { label: string; roleName: string; date: string; startTime: string; endTime: string; waitlist: boolean; requiresApproval: boolean }[]
  /** While the request waits; null otherwise. */
  identity: ConfirmationIdentity | null
  /** « vendredi 1er novembre » and « 18:00 », or null once settled. */
  deadline: { day: string; time: string } | null
  counts: { active: number; requested: number; waiting: number } | null
}

type Counts = { active: number; requested: number; waiting: number }

const BUTTON = "block w-full bg-blue-600 text-white rounded-xl py-3 text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const LINK = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

function shiftName(s: SignupConfirmationDetails["firstShifts"][number]): string {
  return s.label && s.label !== s.roleName ? `${s.roleName} · ${s.label}` : s.roleName
}

type ErrorCode = "network" | "failed" | "rate_limited" | "reserved_answer"
const ERROR_CODES: readonly ErrorCode[] = ["rate_limited", "reserved_answer"]

/** The shifts listed by the email, with what confirming them will do. */
function ShiftList({ shifts }: { shifts: SignupConfirmationDetails["firstShifts"] }) {
  const t = useTranslations("signupConfirmation.shift")
  const tCommon = useTranslations("common")
  const lang = frenchLang(useLocale())
  return (
    <ul role="list" className="divide-y divide-gray-100 bg-gray-50 border border-gray-200 rounded-xl text-sm">
      {shifts.map((s) => {
        const { nextDay, ...hours } = shiftHours(s.startTime, s.endTime)
        return (
          <li key={`${s.label}-${s.date}-${s.startTime}`} className="px-4 py-3">
            <p lang={lang} className="font-medium text-gray-900">{shiftName(s)}</p>
            <p className="text-gray-700">{dayLabel(s.date)}</p>
            <p className="text-gray-700">{tCommon(nextDay ? "timeRangeNextDay" : "timeRange", hours)}</p>
            <p className="text-xs text-gray-600">{t(s.waitlist ? "waitlist" : s.requiresApproval ? "approval" : "held")}</p>
          </li>
        )
      })}
    </ul>
  )
}

export default function SignupEmailConfirmation({ token, state: initial, details }: {
  token: string
  state: SignupConfirmationPageState
  details: SignupConfirmationDetails | null
}) {
  const t = useTranslations("signupConfirmation")
  const tCommon = useTranslations("common")
  const locale = useLocale()
  const [state, setState] = useState<SignupConfirmationPageState>(initial)
  const [counts, setCounts] = useState<Counts | null>(details?.counts ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Refusal<ErrorCode> | null>(null)
  // The button that was pressed is gone with its state: focus moves to the result's heading.
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (state !== initial) headingRef.current?.focus() }, [state, initial])

  const eventHref = details ? `/${encodeURIComponent(details.eventSlug)}` : "/"
  const eventLink = <a href={eventHref} className={LINK}>{t("backToEvent")}</a>

  async function confirm() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/public/confirmations/${encodeURIComponent(token)}/confirm`, { method: "POST" })
      const body = await res.json().catch(() => ({}))
      if (res.ok && body?.ok) {
        setState("confirmed")
        if (body.counts) setCounts(body.counts as Counts)
        return
      }
      if (res.status === 410) setState(confirmRefusedState(body?.code))
      else if (res.status === 404) setState("invalid")
      else if (res.status === 403) setState("unavailable")
      else setError(refusalOf(body, ERROR_CODES, "failed"))
    } catch {
      setError({ code: "network" })
    } finally {
      setBusy(false)
    }
  }

  const heading = <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">{t(`views.${state}.title`)}</h1>

  if (state === "unavailable") {
    return (
      <>
        {heading}
        <p className="text-sm text-gray-700">{t("views.unavailable.text")}</p>
      </>
    )
  }

  if (state === "confirmed") {
    const c = counts ?? { active: 0, requested: 0, waiting: 0 }
    return (
      <>
        {heading}
        <p className="text-sm text-gray-700 mb-4">{details ? t.rich("views.confirmed.text", { eventTitle: details.eventTitle, event: (chunks) => <French locale={locale}>{chunks}</French> }) : t("views.confirmed.textNoEvent")}</p>
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-900 mb-4">
          {c.active > 0 && <p>{t("counts.active", { count: c.active })}</p>}
          {c.requested > 0 && <p>{t("counts.requested", { count: c.requested })}</p>}
          {c.waiting > 0 && <p>{t("counts.waiting", { count: c.waiting })}</p>}
          {c.active + c.requested + c.waiting === 0 && <p>{t("counts.none")}</p>}
        </div>
        <p className="text-sm text-gray-700 mb-4">{t("views.confirmed.next")}</p>
        {eventLink}
      </>
    )
  }

  if (state !== "pending") {
    return (
      <>
        {heading}
        <p className="text-sm text-gray-700 mb-4">{t(`views.${state}.text`)}</p>
        {eventLink}
      </>
    )
  }

  const { name, phone } = details?.identity ?? { name: null, phone: null }
  return (
    <>
      {heading}
      <p className="text-sm text-gray-700 mb-4 wrap-anywhere">
        {t.rich("views.pending.text", {
          eventTitle: details?.eventTitle ?? "",
          organization: teamNameOf(details?.organizationName, tCommon("team")),
          event: (chunks) => <strong lang={frenchLang(locale)}>{chunks}</strong>,
        })}
      </p>
      {details && <ShiftList shifts={details.firstShifts} />}
      {(name || phone) && (
        <div className="mt-4 text-sm text-gray-700">
          <p>{t("identity.intro")}</p>
          <ul role="list" className="mt-1">
            {name && <li className="font-medium text-gray-900">{t("identity.name", { name })}</li>}
            {phone && <li className="font-medium text-gray-900">{t("identity.phone", { phone })}</li>}
          </ul>
          <p className="mt-1 text-xs text-gray-600">{t("identity.notYou")}</p>
        </div>
      )}
      {details?.deadline && (
        <p className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 my-4">
          {t("deadline", details.deadline)}
        </p>
      )}
      {error && <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-800 my-4">{"code" in error ? t(`errors.${error.code}`) : <French locale={locale}>{error.french}</French>}</p>}
      <button type="button" onClick={() => void confirm()} aria-disabled={busy || undefined} className={BUTTON}>
        {t(busy ? "submitting" : "submit")}
      </button>
    </>
  )
}
