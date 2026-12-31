// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

"use client"

import { useTranslations } from "next-intl"
import { useRef, useState } from "react"
import type { AuthorizeParams } from "@/lib/mcp-authorize"

/**
 * The two answers of the MCP consent screen (#1742). Sends the request back to the server, which
 * checks everything again, then follows the address it answers (the assistant's return address).
 */
export default function McpConsentForm({ params, kept = [], clientName, returnHost }: { params: AuthorizeParams; kept?: readonly string[]; clientName: string; returnHost: string }) {
  const t = useTranslations("assistantConsent")
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const errorRef = useRef<HTMLParagraphElement>(null)

  async function answer(decision: "allow" | "deny") {
    if (busy) return
    setBusy(decision)
    setError(null)
    try {
      const res = await fetch("/api/admin/mcp/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, params, kept }) })
      const body = (await res.json().catch(() => null)) as { redirectTo?: string; error?: string } | null
      if (res.ok && body?.redirectTo) {
        // Said before the page unloads, for a screen reader user.
        setLeaving(true)
        const to = body.redirectTo
        setTimeout(() => window.location.assign(to), 300)
        return
      }
      setError(body?.error ?? t("failed"))
    } catch {
      setError(t("offline"))
    }
    setBusy(null)
    requestAnimationFrame(() => errorRef.current?.focus())
  }

  return (
    <div className="space-y-3">
      <p role="status" className={leaving ? "text-sm text-gray-700" : "sr-only"}>{leaving ? t("returning", { host: returnHost }) : ""}</p>
      {error && (
        <p ref={errorRef} tabIndex={-1} role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => answer("allow")}
          aria-disabled={busy !== null || undefined}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 aria-disabled:opacity-60"
        >
          {busy === "allow" ? t("allowing") : t("allow", { client: clientName })}
        </button>
        <button
          type="button"
          onClick={() => answer("deny")}
          aria-disabled={busy !== null || undefined}
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 aria-disabled:opacity-60"
        >
          {busy === "deny" ? t("refusing") : t("refuse")}
        </button>
      </div>
    </div>
  )
}
