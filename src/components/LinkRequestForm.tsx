"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useId, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { announce } from "@/lib/announce"
import { looksLikeEmail } from "@/lib/email-format"

/**
 * When a personal link doesn't work (#376): why it can happen, and a form to get a new one by
 * email. The answer is always the same, whether the address is known or not.
 * `lost` (#1097): the same form on the event page, for a volunteer who has no link at all; no
 * « why it fails » list, its own short line instead. `scrollClass` keeps its controls clear of a
 * fixed bar at the bottom of the screen when they take the focus (WCAG 2.4.11).
 */
type LinkRequestVariant = "invalid" | "lost"

/** The longest address the request route accepts. */
const EMAIL_MAX = 200

export default function LinkRequestForm({ variant = "invalid", scrollClass = "" }: { variant?: LinkRequestVariant; scrollClass?: string } = {}) {
  const t = useTranslations("linkRequest")
  const locale = useLocale()
  const id = useId()
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; french?: boolean } | null>(null)
  const [failed, setFailed] = useState(false)
  // Errors show once the field was left or the form submitted, never while typing the first characters.
  const [touched, setTouched] = useState(false)
  /** The field's error, voiced when the field cannot say it: Enter was pressed in it, so it already has the focus. */
  const [spokenError, setSpokenError] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)

  // The length first: the route accepts 200 characters, and the pattern gets slow on a very long
  // text built for it (#1531).
  const address = email.trim()
  const valid = address.length <= EMAIL_MAX && looksLikeEmail(address)
  const showError = touched && !valid
  const errorText = email.trim().length === 0 ? t("email.missing") : t("email.incomplete")

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!valid) {
      // Shown before the focus moves: the field then has its error to say. The last answer is over.
      flushSync(() => { setTouched(true); setMessage(null); setFailed(false) })
      if (document.activeElement === inputRef.current) announce(setSpokenError, errorText)
      else inputRef.current?.focus()
      return
    }
    setSpokenError("")
    setBusy(true)
    setMessage(null)
    setFailed(false)
    try {
      // The organization comes from the host; in development, from ?org= on this page.
      const org = new URLSearchParams(window.location.search).get("org")
      const res = await fetch(`/api/public/registrations/link${org ? `?org=${encodeURIComponent(org)}` : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      })
      const data = await res.json().catch(() => null)
      setFailed(!res.ok)
      // The answer to an accepted request never varies (LINK_REQUEST_RESPONSE): the page says it itself.
      // A refusal is still the server's sentence, in French.
      if (res.ok) setMessage({ text: t("sent") })
      else setMessage(typeof data?.error === "string" && data.error ? { text: data.error, french: true } : { text: t("failed") })
    } catch {
      setFailed(true)
      setMessage({ text: t("offline") })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="text-left space-y-4">
      {variant === "lost" ? (
        <p className="text-sm text-gray-700">{t("intro")}</p>
      ) : (
        <ol className="list-decimal pl-5 space-y-1 text-sm text-gray-700">
          {(["cut", "cancelled", "new"] as const).map((step) => <li key={step}>{t(`steps.${step}`)}</li>)}
        </ol>
      )}
      <form onSubmit={submit} noValidate className="space-y-2">
        <label htmlFor={`${id}-email`} className="block text-sm font-medium text-gray-700">{t("email.label")} <span aria-hidden="true">*</span></label>
        <input
          id={`${id}-email`}
          ref={inputRef}
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => { setEmail(e.target.value); setSpokenError("") }}
          onBlur={() => { setTouched(true); setSpokenError("") }}
          aria-invalid={showError ? true : undefined}
          aria-describedby={showError ? `${id}-error` : undefined}
          className={`w-full border border-gray-500 rounded-xl px-3 py-3 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500 ${scrollClass}`}
        />
        <p role="status" className="sr-only">{spokenError}</p>
        {showError && <p id={`${id}-error`} className="text-sm text-red-700">{errorText}</p>}
        <button
          type="submit"
          aria-disabled={busy || undefined}
          className={`w-full bg-blue-600 text-white rounded-xl py-3 text-sm font-semibold hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${busy ? "opacity-70 cursor-not-allowed" : ""} ${scrollClass}`}
        >
          {busy ? t("submit.sending") : t(`submit.${variant}`)}
        </button>
      </form>
      <p role="status" aria-live="polite" lang={message?.french ? frenchLang(locale) : undefined} className={`text-sm ${failed ? "text-red-700" : "text-gray-700"}`}>{message?.text}</p>
    </div>
  )
}
