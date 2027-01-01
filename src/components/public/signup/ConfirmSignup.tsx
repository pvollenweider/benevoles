"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useId, useState } from "react"
import Link from "next/link"
import { useSubmit } from "@/lib/use-submit"
import { formRoute, localHref, siteRequest } from "@/lib/site-texts"
import FormStatus from "@/components/FormStatus"

type State = "ok" | "unknown" | "expired" | "used"

/**
 * The confirmation page's content (#810, part 4b): opening the email's link changes nothing; the
 * « Confirmer » button creates the space, then the person chooses a password on the existing
 * account activation page (the answer's link).
 */
export default function ConfirmSignup({ link, state, organizationName }: { link: string; state: State; organizationName: string | null }) {
  const id = useId()
  const { submit, busy, error } = useSubmit()
  // Busy until the browser has left: the link is already used, a second click would fail.
  const [navigating, setNavigating] = useState(false)
  const working = busy || navigating

  if (state !== "ok") {
    const [title, text] = [siteRequest(`confirm.${state}.title`), siteRequest(`confirm.${state}.text`)]
    return (
      <div className="space-y-3">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">{title}</h1>
        <p className="text-base text-gray-700 dark:text-gray-300">{text}</p>
        <p><Link href={localHref("/inscription")} className="text-base text-blue-700 underline underline-offset-2 dark:text-blue-300">{siteRequest("confirm.back")}</Link></p>
      </div>
    )
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault()
    if (working) return
    const outcome = await submit<{ inviteUrl: string }>(() => fetch(formRoute("/api/public/signup/confirm"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: link }),
    }))
    if (outcome.ok) {
      setNavigating(true)
      window.location.assign(outcome.data.inviteUrl)
    }
  }

  return (
    <form onSubmit={confirm} className="space-y-4">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">{siteRequest("confirm.title")}</h1>
      <p className="text-base text-gray-700 dark:text-gray-300 break-words">
        {organizationName
          ? siteRequest.rich("confirm.textNamed", { organisation: organizationName, name: (chunks) => <strong className="text-gray-900 dark:text-gray-100">{chunks}</strong> })
          : siteRequest("confirm.text")}
      </p>
      <FormStatus error={error} errorId={`${id}-error`} />
      <button type="submit" aria-disabled={working || undefined} aria-describedby={error ? `${id}-error` : undefined}
        className={`rounded-xl bg-gray-900 px-5 py-3 text-base font-medium text-white hover:bg-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400 dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-white ${working ? "cursor-wait opacity-80" : ""}`}>
        {siteRequest(working ? "confirm.sending" : "confirm.send")}
      </button>
    </form>
  )
}
