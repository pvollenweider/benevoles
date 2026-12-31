// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import type { McpSwitchOffer } from "@/lib/mcp-oauth"

export type AssistantGrantView = { id: string; clientName: string; clientHost: string; rights: string[]; grantedBy: string; mine: boolean; createdLabel: string; lastUsedLabel: string | null }

/**
 * The organisation's AI assistants (#1742): the owner's switch, then the assistants connected, each
 * with what it may do and a « Retirer l'accès » button (an organiser sees it on their own only).
 */
export default function McpAssistantsPanel({ enabled, personalData, isOwner, grants, offer = "switch", contact = null }: { enabled: boolean; personalData: boolean; isOwner: boolean; grants: AssistantGrantView[]; offer?: McpSwitchOffer; contact?: string | null }) {
  const t = useTranslations("assistants")
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null)
  const statusRef = useRef<HTMLParagraphElement>(null)

  // Focus the message once it is rendered (after the list refresh too), so a keyboard user whose
  // button just disappeared is not left on the page body.
  useEffect(() => {
    if (message) statusRef.current?.focus()
  }, [message])

  async function send(key: string, url: string, init: RequestInit, done: string) {
    if (busy) return
    setBusy(key)
    setMessage(null)
    try {
      const res = await fetch(url, init)
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) setMessage({ kind: "error", text: body?.error ?? t("failed") })
      else {
        setMessage({ kind: "ok", text: done })
        router.refresh()
      }
    } catch {
      setMessage({ kind: "error", text: t("offline") })
    }
    setBusy(null)
  }

  const [confirmOff, setConfirmOff] = useState(false)
  const toggle = () => {
    if (busy) return
    // Switching off withdraws every access: said first, in the project's confirmation dialog.
    if (enabled && grants.length > 0 && !confirmOff) {
      setConfirmOff(true)
      return
    }
    setConfirmOff(false)
    void send("switch", "/api/admin/mcp/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: !enabled }) },
      enabled ? t("turnedOff") : t("turnedOn"))
  }

  return (
    <div className="space-y-5">
      {confirmOff && (
        <ConfirmActionModal
          recap={{
            title: t("off.title"),
            lines: grants.map((g) => t("off.line", { grantedBy: g.grantedBy, client: g.clientName })),
            lead: t("off.lead", { count: grants.length }),
            confirmLabel: t("off.confirm"),
            danger: true,
          }}
          busy={busy === "switch"}
          onConfirm={toggle}
          onCancel={() => setConfirmOff(false)}
        />
      )}
      <p ref={statusRef} tabIndex={-1} role={message?.kind === "error" ? "alert" : undefined} className={message ? `rounded-lg border px-3 py-2 text-sm focus:outline-none ${message.kind === "ok" ? "border-green-200 bg-green-50 text-green-900" : "border-red-200 bg-red-50 text-red-800"}` : "sr-only"}>
        {message?.text ?? ""}
      </p>

      <section aria-labelledby="mcp-switch-heading" className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
        <h2 id="mcp-switch-heading" className="text-sm font-semibold text-gray-900">{t("access.title")}</h2>
        <p className="text-sm text-gray-700">
          {enabled
            ? t("access.on")
            : t("access.off")}
        </p>
        {offer === "join_beta" ? (
          <p className="text-sm text-gray-700">
            {t("beta.intro")}{" "}
            {isOwner
              ? <>{t.rich("beta.join", { link: (chunks) => <Link href="/admin/settings/admins#org-beta-title" className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{chunks}</Link> })}</>
              : t("beta.askOwner")}
          </p>
        ) : offer === "unavailable" ? (
          <p className="text-sm text-gray-700">
            {t("beta.closed")}
            {contact && <>{" "}{t.rich("beta.contact", { contact, link: (chunks) => <a href={`mailto:${contact}`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{chunks}</a> })}</>}
          </p>
        ) : isOwner ? (
          <button type="button" onClick={toggle} aria-disabled={busy !== null || undefined}
            className={`rounded-lg px-4 py-2 text-sm font-semibold aria-disabled:opacity-60 ${enabled ? "border border-gray-300 bg-white text-gray-800 hover:bg-gray-50" : "bg-blue-600 text-white hover:bg-blue-700"}`}>
            {busy === "switch" ? t("saving") : enabled ? t("access.turnOff") : t("access.turnOn")}
          </button>
        ) : (
          <p className="text-sm text-gray-600">{t("access.ownerOnly")}</p>
        )}
      </section>

      {enabled && (
        <section aria-labelledby="mcp-personal-heading" className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
          <h2 id="mcp-personal-heading" className="text-sm font-semibold text-gray-900">{t("personal.title")}</h2>
          <p className="text-sm text-gray-700">
            {personalData
              ? t("personal.on")
              : t("personal.off")}
          </p>
          {isOwner && (
            <button type="button" aria-disabled={busy !== null || undefined}
              onClick={() => send("personal", "/api/admin/mcp/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ personalData: !personalData }) },
                personalData ? t("personal.removed") : t("personal.allowed"))}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 aria-disabled:opacity-60">
              {busy === "personal" ? t("saving") : personalData ? t("personal.stop") : t("personal.allow")}
            </button>
          )}
        </section>
      )}

      <section aria-labelledby="mcp-grants-heading" className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
        <h2 id="mcp-grants-heading" className="text-sm font-semibold text-gray-900">{t("connected.title")}</h2>
        {grants.length === 0 ? (
          <p className="text-sm text-gray-600">{t("connected.none")}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {grants.map((g) => (
              <li key={g.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <p className="text-sm font-semibold text-gray-900">{g.clientName} <span className="font-normal text-gray-600">({g.clientHost})</span></p>
                <p className="text-sm text-gray-700">{g.lastUsedLabel ? t("connected.used", { grantedBy: g.grantedBy, date: g.createdLabel, used: g.lastUsedLabel }) : t("connected.unused", { grantedBy: g.grantedBy, date: g.createdLabel })}</p>
                <ul className="list-disc pl-5 text-sm text-gray-700">
                  {g.rights.map((r) => <li key={r}>{r}</li>)}
                </ul>
                {(isOwner || g.mine) && (
                  <button type="button" aria-disabled={busy !== null || undefined}
                    onClick={() => send(g.id, `/api/admin/mcp/grants/${encodeURIComponent(g.id)}`, { method: "DELETE" }, t("connected.removed", { client: g.clientName }))}
                    className="mt-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 aria-disabled:opacity-60">
                    {busy === g.id ? t("connected.removing") : <>{t.rich("connected.remove", { grantedBy: g.grantedBy, client: g.clientName, host: g.clientHost, span: (chunks) => <span className="sr-only">{chunks}</span> })}</>}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
