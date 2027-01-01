"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"
import { signIn } from "next-auth/react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import FormStatus from "@/components/FormStatus"
import { useSubmit } from "@/lib/use-submit"
import { useHydrated } from "@/lib/use-hydrated"
import { loginDestination } from "@/lib/admin-next"

const inputClass = "w-full border border-gray-500 rounded-xl px-3 py-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * The organiser sign-in form. `showSignupLink`: the hosted service offers « Demander un espace »
 * under the form (#1671); the page (a server component, page.tsx) decides, this one cannot read the
 * environment.
 */
export default function LoginForm({ showSignupLink = false }: { showSignupLink?: boolean }) {
  const t = useTranslations("signIn")
  const id = useId()
  const router = useRouter()
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const [loading, setLoading] = useState(false)
  // signIn isn't a fetch: only the error handling of the shared hook is used here.
  const { error, fail, isInvalid, reset, quiet, alertShown } = useSubmit()
  // Before hydration the form has no submit handler: a tap on a slow phone reloaded the empty page
  // and lost what was typed (seen in E2E as a login stuck on /admin/login, #592). The button stays
  // disabled until the handler is attached. The fields are uncontrolled (read at submit): with a
  // `value` prop, the re-render right after hydration would erase what was typed or autofilled.
  const hydrated = useHydrated()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busyRef.current) return
    const email = emailRef.current?.value ?? ""
    const password = passwordRef.current?.value ?? ""
    if (!email.trim()) { fail(t("login.emailMissing"), "email", emailRef.current); return }
    if (!password) { fail(t("login.passwordMissing"), "password", passwordRef.current); return }
    busyRef.current = true
    setLoading(true)
    reset()
    try {
      const result = await signIn("credentials", { email: email.trim(), password, redirect: false })
      if (result?.error) {
        fail(t("login.wrong"), "password", passwordRef.current)
        return
      }
      // Back to the admin page that sent here (the proxy's callbackUrl), the dashboard otherwise (#1098).
      const callbackUrl = new URLSearchParams(window.location.search).get("callbackUrl")
      router.push(loginDestination(callbackUrl))
      router.refresh()
    } catch {
      fail(t("login.offline"))
    } finally {
      busyRef.current = false
      setLoading(false)
    }
  }

  const wrongCredentials = error === t("login.wrong")
  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">{t("login.title")}</h1>
          <p className="text-gray-600 text-sm mt-1">{t("login.intro")}</p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
          <div>
            <label htmlFor={`${id}-email`} className="block text-sm font-medium text-gray-700 mb-1">{t("email")}</label>
            <input
              id={`${id}-email`}
              ref={emailRef}
              type="email"
              aria-invalid={isInvalid("email") || (wrongCredentials ? true : undefined)}
              aria-describedby={error ? `${id}-error` : undefined}
              className={inputClass}
              autoComplete="email"
            />
          </div>
          <div>
            <label htmlFor={`${id}-password`} className="block text-sm font-medium text-gray-700 mb-1">{t("login.password")}</label>
            <input
              id={`${id}-password`}
              ref={passwordRef}
              type="password"
              aria-invalid={isInvalid("password")}
              aria-describedby={error ? `${id}-error` : undefined}
              className={inputClass}
              autoComplete="current-password"
            />
          </div>

          <FormStatus error={error} errorId={`${id}-error`} quiet={quiet} alertShown={alertShown} />

          <button
            type="submit"
            disabled={!hydrated}
            aria-disabled={loading || undefined}
            className={`w-full bg-gray-900 text-white rounded-xl py-3 text-sm font-medium hover:bg-gray-800 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800 disabled:opacity-80 disabled:cursor-wait ${loading ? "opacity-80 cursor-wait" : ""}`}
          >
            {loading ? t("login.busy") : t("login.submit")}
          </button>
          <noscript>
            <p className="text-sm text-gray-700">{t("login.noScript")}</p>
          </noscript>
          <div className="text-center">
            <Link href="/admin/forgot-password" className="text-sm text-gray-700 underline underline-offset-2 hover:text-gray-900">
              {t("login.forgotten")}
            </Link>
          </div>
          <div className="text-center">
            <Link href="/admin/reactivate" className="text-sm text-gray-700 underline underline-offset-2 hover:text-gray-900">
              {t("login.reactivate")}
            </Link>
          </div>
          {showSignupLink && (
            <div className="text-center">
              {/* Loaded whole: the public site is in French, this page may not be (#1981). */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/inscription" className="text-sm text-gray-700 underline underline-offset-2 hover:text-gray-900">
                {t("login.askSpace")}
              </a>
            </div>
          )}
        </form>
      </div>
    </main>
  )
}
