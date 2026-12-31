"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useState } from "react"
import Link from "next/link"
import { announce } from "@/lib/announce"
import Switch from "@/components/public/Switch"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import { SWAPS_APPROVAL_HINT, SWAPS_APPROVAL_LABEL, SWAPS_OPTION_HINT, SWAPS_OPTION_LABEL } from "@/lib/shift-swap-text"

/**
 * « Échanges de créneaux » (#1174, beta), on the event's information page, like the sectors card:
 * immediate switches saved by their own route, apart from the autosaved event form, whose state
 * flips only once the server agreed. Turning swaps off while requests are under way asks first:
 * the server answers 409 with how many, counted under its lock, and the confirmation sends again.
 * « Valider chaque échange » appears once swaps are on.
 */
export default function EventShiftSwapsOption({ eventId, initialEnabled, initialApproval }: { eventId: string; initialEnabled: boolean; initialApproval: boolean }) {
  const t = useTranslations("eventSettings")
  const [enabled, setEnabled] = useState(initialEnabled)
  const [approval, setApproval] = useState(initialApproval)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  const [confirmOff, setConfirmOff] = useState<{ text: string } | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)

  async function save(body: { enabled?: boolean; approval?: boolean; confirm?: boolean }): Promise<boolean> {
    setSaving(true)
    setStatus("")
    setError("")
    try {
      const res = await fetch(`/api/admin/events/${eventId}/swaps/mode`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      const data = await res.json().catch(() => ({}))
      setSaving(false)
      if (res.ok) {
        setEnabled(!!data.shiftSwapsEnabled)
        setApproval(!!data.shiftSwapsApproval)
        if (body.enabled === true) announce(setStatus, t("swaps.turnedOn"))
        else if (body.enabled === false) announce(setStatus, t("swaps.turnedOff"))
        else announce(setStatus, data.shiftSwapsApproval ? t("swaps.approvalOn") : t("swaps.approvalOff"))
        return true
      }
      if (res.status === 409 && typeof data.openCount === "number") {
        setConfirmError(null)
        setConfirmOff({ text: typeof data.error === "string" ? data.error : "" })
        return false
      }
      announce(setError, typeof data.error === "string" ? data.error : t("swaps.saveFailed"))
    } catch {
      setSaving(false)
      announce(setError, t("swaps.saveOffline"))
    }
    return false
  }

  async function confirmSwitchOff() {
    setSaving(true)
    setConfirmError(null)
    try {
      const res = await fetch(`/api/admin/events/${eventId}/swaps/mode`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: false, confirm: true }) })
      const data = await res.json().catch(() => ({}))
      setSaving(false)
      if (!res.ok) { setConfirmError(typeof data.error === "string" ? data.error : t("swaps.saveFailed")); return }
      setEnabled(false)
      setConfirmOff(null)
      announce(setStatus, t("swaps.stopped"))
    } catch {
      setSaving(false)
      setConfirmError(t("swaps.stopOffline"))
    }
  }

  return (
    <section aria-labelledby="event-swaps-title" className="bg-white border border-gray-200 rounded-2xl p-5 space-y-2" data-event-swaps="1">
      <h2 id="event-swaps-title" className="text-base font-semibold text-gray-900">
        {t.rich("swaps.title", { span: (chunks) => <span className="ml-1 rounded-md bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-700">{chunks}</span> })}
      </h2>
      <Switch checked={enabled} onToggle={() => { if (!saving) void save({ enabled: !enabled }) }} busy={saving} describedBy={error ? "event-swaps-hint event-swaps-error" : "event-swaps-hint"} data-swaps-switch="1">
        {SWAPS_OPTION_LABEL}
      </Switch>
      <p id="event-swaps-hint" className="text-xs text-gray-600">{SWAPS_OPTION_HINT}</p>
      {enabled && (
        <>
          <Switch checked={approval} onToggle={() => { if (!saving) void save({ approval: !approval }) }} busy={saving} describedBy={error ? "event-swaps-approval-hint event-swaps-error" : "event-swaps-approval-hint"} data-swaps-approval-switch="1">
            {SWAPS_APPROVAL_LABEL}
          </Switch>
          <p id="event-swaps-approval-hint" className="text-xs text-gray-600">{SWAPS_APPROVAL_HINT}</p>
          <p className="text-sm">
            <Link href={`/admin/events/${eventId}/registrations#echanges`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("swaps.see")}</Link>
          </p>
        </>
      )}
      <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      <p id="event-swaps-error" role="alert" className={error ? "text-sm text-red-700" : "sr-only"}>{error}</p>
      {confirmOff && (
        <ConfirmActionModal
          recap={{
            title: t("swaps.stop.question"),
            lead: confirmOff.text,
            lines: [t("swaps.stop.done"), t("swaps.stop.logged")],
            confirmLabel: t("swaps.stop.stop"),
            cancelLabel: t("swaps.stop.keep"),
            danger: true,
          }}
          busy={saving}
          error={confirmError}
          onConfirm={() => void confirmSwitchOff()}
          onCancel={() => setConfirmOff(null)}
        />
      )}
    </section>
  )
}
