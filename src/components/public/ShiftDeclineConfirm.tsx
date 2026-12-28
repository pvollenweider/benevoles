"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { teamNameOf } from "@/lib/team-name"
import { useLayoutEffect, useRef, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import French from "@/i18n/French"
import { frenchLang } from "@/i18n/locales"
import { refusalOf, type Refusal } from "@/i18n/refusal"
import { shiftDeclineApiPath, type ShiftDeclineSecret } from "@/lib/shift-declines"

type State = "open" | "cancelled" | "full" | "past" | "registered" | "declined" | "deleted" | "invalid"

type Props = {
  secret: ShiftDeclineSecret
  token: string
  shiftId: string
  state: State
  eventTitle?: string
  /** The shift's name, day and hours, for the answerable page. */
  shiftName?: string
  shiftDay?: string
  shiftHours?: string
  organizationName?: string
  /** The member's answer date, on an already answered shift. */
  declinedOn?: string
}

/** The refusals this page has its own text for: the request's `code`, or the shift's state meanwhile. */
const ERROR_CODES = ["rate_limited", "link_gone", "org_unavailable", "deleted", "cancelled", "full", "past", "registered"] as const
type ErrorCode = (typeof ERROR_CODES)[number] | "network" | "changed"

/**
 * « Je ne peux pas » for one precise shift (#1303): the confirmation page the open-shifts email
 * links to. The page only reads; the single button sends the POST. One heading, one button at
 * most, the result announced in place (role="status", focused), usable at 320 px and with the
 * keyboard only. No reason, no free text, no undo: taking the shift later removes the answer.
 */
export default function ShiftDeclineConfirm({ secret, token, shiftId, state, eventTitle, shiftName, shiftDay, shiftHours, declinedOn, organizationName }: Props) {
  const t = useTranslations("shiftDecline")
  const team = teamNameOf(organizationName, useTranslations("common")("team"))
  const locale = useLocale()
  // The shift and event names, written by the organisation.
  const lang = frenchLang(locale)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Refusal<ErrorCode> | null>(null)
  const resultRef = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => { if (done) resultRef.current?.focus() }, [done])

  async function confirm() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(shiftDeclineApiPath(secret, token, shiftId), { method: "POST" })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(refusalOf<ErrorCode>(body, ERROR_CODES, "network"))
        return
      }
      if (body?.success === false) {
        // The shift changed between the page and the button: say why, never an error page.
        setError(refusalOf<ErrorCode>({ code: body.state, error: body.message }, ERROR_CODES, "changed"))
        return
      }
      setDone(true)
    } catch {
      setError({ code: "network" })
    } finally {
      setBusy(false)
    }
  }

  if (state === "open" && !done) {
    return (
      <>
        <h1 lang={lang} className="text-xl font-bold text-gray-900 break-words">{shiftName}</h1>
        {eventTitle && <p lang={lang} className="mt-1 text-sm text-gray-700 break-words">{eventTitle}</p>}
        <p className="mt-3 text-sm text-gray-800">
          {shiftDay}, {shiftHours}
        </p>
        <p className="mt-4 text-sm text-gray-700 wrap-anywhere">
          {t("intro", { organization: team })}
        </p>
        <button
          type="button"
          onClick={confirm}
          aria-disabled={busy || undefined}
          aria-busy={busy || undefined}
          className="mt-6 w-full min-h-11 rounded-xl bg-blue-600 px-5 py-3 text-base font-semibold text-white hover:bg-blue-700 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {t(busy ? "submitting" : "submit")}
        </button>
        {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{"code" in error ? t(`errors.${error.code}`) : <French locale={locale}>{error.french}</French>}</p>}
      </>
    )
  }

  if (state === "open" && done) {
    return (
      <>
        <h1 lang={lang} className="text-xl font-bold text-gray-900 break-words">{shiftName}</h1>
        <p ref={resultRef} tabIndex={-1} role="status" className="mt-4 rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm text-gray-800 wrap-anywhere focus:outline-none">
          {t("done", { organization: team })}
        </p>
      </>
    )
  }

  const view = state as Exclude<State, "open">
  return (
    <>
      <h1 className="text-xl font-bold text-gray-900 break-words">{t(`views.${view}.title`)}</h1>
      <p className="mt-3 text-sm text-gray-700 wrap-anywhere">
        {view === "declined" ? t("views.declined.text", { declinedOn: declinedOn ?? "", organization: team }) : t(`views.${view}.text`)}
      </p>
    </>
  )
}
