// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

"use client"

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
      if (!res.ok) setMessage({ kind: "error", text: body?.error ?? "L'action n'a pas abouti. Réessayez." })
      else {
        setMessage({ kind: "ok", text: done })
        router.refresh()
      }
    } catch {
      setMessage({ kind: "error", text: "Connexion interrompue : rien n'a été modifié. Réessayez." })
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
      enabled ? "Assistants IA désactivés. Les accès donnés ont été retirés." : "Assistants IA activés. Un organisateur peut maintenant autoriser un assistant depuis celui-ci.")
  }

  return (
    <div className="space-y-5">
      {confirmOff && (
        <ConfirmActionModal
          recap={{
            title: "Désactiver les assistants IA ?",
            lines: grants.map((g) => `${g.clientName}, autorisé par ${g.grantedBy}`),
            lead: `L'accès ${grants.length > 1 ? `des ${grants.length} assistants connectés sera retiré` : "de l'assistant connecté sera retiré"}. Pour les réactiver, chaque organisateur devra les autoriser de nouveau.`,
            confirmLabel: "Désactiver",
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
        <h2 id="mcp-switch-heading" className="text-sm font-semibold text-gray-900">Accès des assistants IA</h2>
        <p className="text-sm text-gray-700">
          {enabled
            ? "Activé : un organisateur peut autoriser un assistant IA (Claude, par exemple) à lire les données de l'organisation en son nom."
            : "Désactivé : aucun assistant IA ne peut accéder aux données de l'organisation."}
        </p>
        {offer === "join_beta" ? (
          <p className="text-sm text-gray-700">
            Les assistants IA sont une fonction en bêta.{" "}
            {isOwner
              ? <>Pour les activer, rejoignez d&apos;abord la bêta dans <Link href="/admin/settings/admins#org-beta-title" className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Paramètres, section Fonctions bêta</Link>.</>
              : "Un propriétaire de l'organisation peut rejoindre la bêta pour les activer."}
          </p>
        ) : offer === "unavailable" ? (
          <p className="text-sm text-gray-700">
            Les assistants IA sont en bêta et ne sont pas encore ouverts à de nouvelles organisations.
            {contact && <>{" "}Pour demander l&apos;accès, écrivez à{" "}
              <a href={`mailto:${contact}`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{contact}</a>.</>}
          </p>
        ) : isOwner ? (
          <button type="button" onClick={toggle} aria-disabled={busy !== null || undefined}
            className={`rounded-lg px-4 py-2 text-sm font-semibold aria-disabled:opacity-60 ${enabled ? "border border-gray-300 bg-white text-gray-800 hover:bg-gray-50" : "bg-blue-600 text-white hover:bg-blue-700"}`}>
            {busy === "switch" ? "Enregistrement…" : enabled ? "Désactiver les assistants IA" : "Activer les assistants IA"}
          </button>
        ) : (
          <p className="text-sm text-gray-600">Seul un propriétaire peut changer ce réglage.</p>
        )}
      </section>

      {enabled && (
        <section aria-labelledby="mcp-personal-heading" className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
          <h2 id="mcp-personal-heading" className="text-sm font-semibold text-gray-900">Coordonnées et réponses des bénévoles</h2>
          <p className="text-sm text-gray-700">
            {personalData
              ? "Autorisées : un organisateur peut donner à un assistant les emails, téléphones, réponses aux questions et commentaires des bénévoles. Ces données partent alors chez le fournisseur de l'assistant."
              : "Non autorisées : les assistants voient les prénoms, noms, créneaux et présences, jamais les emails, téléphones, réponses aux questions ni commentaires."}
          </p>
          {isOwner && (
            <button type="button" aria-disabled={busy !== null || undefined}
              onClick={() => send("personal", "/api/admin/mcp/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ personalData: !personalData }) },
                personalData ? "Coordonnées et réponses retirées aux assistants, y compris aux accès déjà donnés." : "Coordonnées et réponses autorisées. Chaque organisateur choisit de les donner ou non à son assistant.")}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 aria-disabled:opacity-60">
              {busy === "personal" ? "Enregistrement…" : personalData ? "Ne plus autoriser les coordonnées et réponses" : "Autoriser les coordonnées et réponses"}
            </button>
          )}
        </section>
      )}

      <section aria-labelledby="mcp-grants-heading" className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
        <h2 id="mcp-grants-heading" className="text-sm font-semibold text-gray-900">Assistants connectés</h2>
        {grants.length === 0 ? (
          <p className="text-sm text-gray-600">Aucun assistant n&apos;a accès à l&apos;organisation.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {grants.map((g) => (
              <li key={g.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <p className="text-sm font-semibold text-gray-900">{g.clientName} <span className="font-normal text-gray-600">({g.clientHost})</span></p>
                <p className="text-sm text-gray-700">Autorisé par {g.grantedBy} le {g.createdLabel}{g.lastUsedLabel ? `, dernière utilisation le ${g.lastUsedLabel}` : ", pas encore utilisé"}.</p>
                <ul className="list-disc pl-5 text-sm text-gray-700">
                  {g.rights.map((r) => <li key={r}>{r}</li>)}
                </ul>
                {(isOwner || g.mine) && (
                  <button type="button" aria-disabled={busy !== null || undefined}
                    onClick={() => send(g.id, `/api/admin/mcp/grants/${encodeURIComponent(g.id)}`, { method: "DELETE" }, `Accès de ${g.clientName} retiré.`)}
                    className="mt-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 aria-disabled:opacity-60">
                    {busy === g.id ? "Retrait…" : <>Retirer l&apos;accès<span className="sr-only"> de {g.clientName} ({g.clientHost}), autorisé par {g.grantedBy}</span></>}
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
