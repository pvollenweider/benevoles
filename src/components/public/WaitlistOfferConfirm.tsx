"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useId, useLayoutEffect, useRef, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import French from "@/i18n/French"
import { frenchLang } from "@/i18n/locales"
import { refusalOf, type Refusal } from "@/i18n/refusal"
import { type WaitlistOfferPageState, type WaitlistOfferView as View } from "@/lib/waitlist-offer"
import { isOrgUnavailable, orgUnavailableContact, orgUnavailableCopy } from "@/lib/org-lifecycle"
import type { WorkloadRefusal } from "@/lib/workload-refusal"
import { workloadRefusalText } from "@/lib/workload-texts"
import { OrgUnavailableText } from "@/components/public/OrgUnavailableNotice"

export type WaitlistOfferDetails = {
  eventTitle: string
  shiftLabel: string
  /** « Samedi 4 juillet » */
  day: string
  /** « de 10h à 12h » */
  time: string
  /** « Confirme avant … », or null without a deadline. */
  deadline: string | null
  /** « Sur validation » shift (#484): accepting sends a request. */
  requiresApproval: boolean
}

/** The server's refusals this page has its own text for; any other comes in French, and says so. */
type ErrorCode = "offer_gone" | "offer_expired" | "rate_limited" | "network"
const ERROR_CODES: readonly ErrorCode[] = ["offer_gone", "offer_expired", "rate_limited"]

const LINK_CLASS = "inline-flex min-h-11 items-center text-sm font-medium text-blue-700 underline underline-offset-2 rounded hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * The page the offer email's link opens (#1044). Reading it changes nothing: mail scanners and link
 * previews open links, some run the page's scripts. The « Prendre la place » button accepts the
 * offer (POST), like the sign-up confirmation page (#810).
 */
export default function WaitlistOfferConfirm({ token, state, details, contact = null }: { token: string; state: WaitlistOfferPageState; details: WaitlistOfferDetails | null; /** The instance's contact address, for the unavailable view. */ contact?: string | null }) {
  const id = useId()
  const t = useTranslations("waitlistOffer.page")
  const tError = useTranslations("waitlistOffer.errors")
  const tWorkload = useTranslations("workload")
  const tUnavailable = useTranslations("orgUnavailable")
  const locale = useLocale()
  // Texts written by the organisation, and the refusals without a text of their own here.
  const fr = frenchLang(locale)
  const [view, setView] = useState<View>(state)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Refusal<ErrorCode> | { said: string } | null>(null)
  const [goneMessage, setGoneMessage] = useState<Refusal<ErrorCode> | null>(null)
  const [contactAddress, setContactAddress] = useState(contact)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const initialView = useRef<View>(state)

  // The view swapped under the visitor (the button is gone): focus and announce the new heading,
  // and keep the tab title in step. Not on the first render, where the heading is the page itself.
  useLayoutEffect(() => {
    if (view === initialView.current) return
    document.title = t(`views.${view}.tab`)
    headingRef.current?.focus()
  }, [view, t])

  async function accept(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/public/waitlist/${encodeURIComponent(token)}/confirm`, { method: "POST" })
      const data = await res.json().catch(() => ({})) as { success?: boolean; requested?: boolean; error?: string; code?: string; refusal?: WorkloadRefusal }
      if (res.ok && data.success) {
        setView(data.requested ? "requestSent" : "confirmed")
      } else if (res.status === 403 && isOrgUnavailable(data)) {
        // The organisation was closed since the page loaded: nothing to accept, nothing to show.
        setContactAddress(orgUnavailableContact(data) ?? contact)
        setView("unavailable")
      } else if (res.status === 404 || res.status === 410) {
        // The offer is gone (expired, already taken): the button could only fail again.
        setGoneMessage(refusalOf(data, ERROR_CODES, "offer_gone"))
        setView("gone")
      } else {
        const said = data.refusal?.code === "workload" ? workloadRefusalText(data.refusal, "offer", tWorkload) : null
        setError(said === null ? refusalOf(data, ERROR_CODES, "network") : { said })
      }
    } catch {
      setError({ code: "network" })
    } finally {
      setBusy(false)
    }
  }

  const refusalText = (r: Refusal<ErrorCode> | { said: string }) => ("said" in r ? r.said : "code" in r ? tError(r.code) : <French locale={locale}>{r.french}</French>)

  const heading = (
    <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 outline-none break-words">
      {t(`views.${view}.title`)}
    </h1>
  )
  const myLink = view === "invalid"
    ? <Link href="/" className={LINK_CLASS}>{t("home")}</Link>
    : <Link href={`/my/${encodeURIComponent(token)}`} className={LINK_CLASS}>{t("mySignup")}</Link>

  if (view === "offered" && details) {
    return (
      <form onSubmit={accept} className="text-left">
        {heading}
        <p className="text-sm text-gray-700 mb-4">
          {t.rich("intro", { eventTitle: details.eventTitle, event: (chunks) => <strong lang={fr} className="text-gray-900 break-words">{chunks}</strong> })}
        </p>
        <dl className="rounded-xl bg-gray-50 border border-gray-200 px-4 py-3 text-sm grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 mb-4">
          <dt className="text-gray-700">{t("shift")}</dt>
          <dd lang={fr} className="font-medium text-gray-900 break-words">{details.shiftLabel}</dd>
          <dt className="text-gray-700">{t("date")}</dt>
          <dd className="font-medium text-gray-900">{details.day}</dd>
          <dt className="text-gray-700">{t("time")}</dt>
          <dd className="font-medium text-gray-900">{details.time}</dd>
        </dl>
        {details.deadline && <p className="text-sm text-amber-900 mb-3">{details.deadline}</p>}
        {details.requiresApproval && (
          <p className="text-sm text-gray-700 mb-3">{t("approval")}</p>
        )}
        <p id={`${id}-error`} role="alert" className={`text-sm font-medium text-red-700 ${error ? "mb-3 bg-red-50 border border-red-200 rounded-xl px-3 py-2" : "sr-only"}`}>{error ? refusalText(error) : ""}</p>
        <button
          type="submit"
          aria-disabled={busy || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="w-full min-h-11 bg-blue-600 text-white rounded-xl py-3 text-sm font-medium hover:bg-blue-700 aria-disabled:opacity-90 aria-disabled:cursor-wait transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
        >
          {t(busy ? "submitting" : "submit")}
        </button>
        <p className="text-sm text-gray-700 mt-4">
          {t("decline")}
        </p>
        <p>{myLink}</p>
      </form>
    )
  }

  if (view === "unavailable") {
    // No link out: the organisation's pages, its home included, are closed too.
    return (
      <div className="text-center">
        {heading}
        <OrgUnavailableText audience="volunteer" contact={contactAddress} copy={orgUnavailableCopy("volunteer", tUnavailable)} />
      </div>
    )
  }

  const text = view === "gone" ? goneMessage && refusalText(goneMessage) : view === "offered" ? null : t(`views.${view}.text`)
  return (
    <div className="text-center">
      {view === "confirmed" && <span aria-hidden="true" className="text-5xl block mb-4">🎉</span>}
      {heading}
      {text && <p className="text-sm text-gray-700 mb-4">{text}</p>}
      <p>{myLink}</p>
    </div>
  )
}
