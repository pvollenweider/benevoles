"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useLocale, useTranslations } from "next-intl"
import { useEffect, useEffectEvent, useId, useRef, useState, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import PasswordRules from "@/components/PasswordRules"
import FormStatus from "@/components/FormStatus"
import { useSubmit } from "@/lib/use-submit"

const inputClass = "w-full border border-gray-500 rounded-xl px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const buttonLink = "inline-block bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

function AcceptInviteForm() {
  const t = useTranslations("signIn")
  const id = useId()
  const locale = useLocale()
  const searchParams = useSearchParams()
  const token = searchParams.get("token") ?? ""
  const passwordRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)
  const doneRef = useRef<HTMLHeadingElement>(null)
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [done, setDone] = useState(false)
  const [tokenError, setTokenError] = useState<{ text: string; locale: string } | null>(null)
  const [checking, setChecking] = useState(() => !!token)
  const { submit, busy, error, fail, isInvalid, quiet, alertShown } = useSubmit()

  // Read by the check below, which the texts must not start again.
  const refusedText = useEffectEvent((said: unknown) => ({ text: typeof said === "string" ? said : t("invite.expired"), locale }))

  useEffect(() => { if (done) doneRef.current?.focus() }, [done])

  useEffect(() => {
    if (!token) return
    let cancelled = false
    fetch(`/api/admin/accept-invite?token=${encodeURIComponent(token)}`)
      .then((res) => res.json().catch(() => ({})))
      .then((data) => {
        if (cancelled) return
        if (data?.valid !== true) {
          setTokenError(refusedText(data?.error))
        }
      })
      .catch(() => {
        // Precheck failing (e.g. offline) shouldn't block the form; the POST on submit re-validates.
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  if (!token) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-700">{t("invite.invalidSentence")}</p>
      </div>
    )
  }

  if (checking) {
    return (
      <p className="text-sm text-gray-600 text-center py-12" role="status">
        {t("invite.checking")}
      </p>
    )
  }

  if (tokenError) {
    return (
      <div className="text-center space-y-4 py-8" role="alert">
        <h2 className="font-semibold text-gray-900">{t("invite.invalid")}</h2>
        <p className="text-sm text-gray-600">{tokenError.locale === locale ? tokenError.text : t("invite.expired")}</p>
        <Link href="/admin/login" className={buttonLink}>{t("login.submit")}</Link>
      </div>
    )
  }

  if (done) {
    return (
      <div className="text-center space-y-4 py-8">
        <h2 ref={doneRef} tabIndex={-1} className="font-semibold text-gray-900 focus:outline-none">{t("invite.done")}</h2>
        <p className="text-sm text-gray-600">{t("invite.doneText")}</p>
        <Link href="/admin/login" className={buttonLink}>{t("login.submit")}</Link>
      </div>
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!password) { fail(t("password.missing"), "password", passwordRef.current); return }
    if (password !== confirm) { fail(t("password.mismatch"), "confirm", confirmRef.current); return }
    const outcome = await submit(() => fetch("/api/admin/accept-invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    }), { silent: true })
    if (outcome.ok) { setDone(true); return }
    fail(outcome.error, outcome.status === 400 ? "password" : undefined, outcome.status === 400 ? passwordRef.current : null)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor={`${id}-password`} className="block text-sm font-medium text-gray-700 mb-1">{t("password.new")}</label>
        <input
          id={`${id}-password`}
          ref={passwordRef}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-describedby={`${id}-rules${error ? ` ${id}-error` : ""}`}
          aria-invalid={isInvalid("password")}
          className={inputClass}
          autoComplete="new-password"
        />
        <PasswordRules password={password} id={`${id}-rules`} />
      </div>
      <div>
        <label htmlFor={`${id}-confirm`} className="block text-sm font-medium text-gray-700 mb-1">{t("password.confirm")}</label>
        <input
          id={`${id}-confirm`}
          ref={confirmRef}
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-describedby={error ? `${id}-error` : undefined}
          aria-invalid={isInvalid("confirm")}
          className={inputClass}
          autoComplete="new-password"
        />
      </div>
      <FormStatus error={error} errorId={`${id}-error`} quiet={quiet} alertShown={alertShown} />
      <button
        type="submit"
        aria-disabled={busy || undefined}
        className={`w-full ${buttonLink} text-center ${busy ? "opacity-80 cursor-wait" : ""}`}
      >
        {busy ? t("saving") : t("invite.submit")}
      </button>
    </form>
  )
}

export default function AcceptInvitePage() {
  const t = useTranslations("signIn")
  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="bg-white border border-gray-200 rounded-2xl p-8 w-full max-w-sm space-y-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{t("invite.title")}</h1>
          <p className="text-sm text-gray-600 mt-1">{t("invite.intro")}</p>
        </div>
        <Suspense fallback={<p className="text-sm text-gray-600">{t("loading")}</p>}>
          <AcceptInviteForm />
        </Suspense>
      </div>
    </main>
  )
}
