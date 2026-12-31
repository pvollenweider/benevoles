"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useEffectEvent, useId, useRef, useState } from "react"
import { announce } from "@/lib/announce"
import { shiftShareRegistrationsText, type AdminShiftLink } from "@/lib/shift-share-links"
import ModalShell from "@/components/admin/ModalShell"
import { useNativeShare } from "@/components/admin/EventShareLink"

const textButton =
  "inline-block py-3 sm:py-0.5 text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const outlineButton =
  "inline-flex items-center min-h-9 text-sm font-medium border border-blue-600 text-blue-700 px-3 py-1.5 rounded-xl hover:bg-blue-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/** The panel's link, once created (the POST is idempotent: the same shift returns the same link). */
type PanelProps = { eventId: string; shiftId: string; shiftName: string; onClose: () => void }

/**
 * « Partager ce créneau » (#1386): on a shift of « Où manque-t-il du monde ? » that still needs
 * people, a public link to that one shift, to paste into the association's chat group or page.
 * The link is created on first use (idempotent, so the URL and its QR code never change), copied
 * or shared like the event's link, and its « accepter après la fermeture » option is saved on
 * change. The counter reads the registrations the link brought.
 */
export default function ShiftShareButton({ eventId, shiftId, shiftName }: { eventId: string; shiftId: string; shiftName: string }) {
  const t = useTranslations("shareLink")
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={textButton}>
        {t.rich("shift.open", { name: shiftName, span: (chunks) => <span className="sr-only">{chunks}</span> })}
      </button>
      {open && <ShiftSharePanel eventId={eventId} shiftId={shiftId} shiftName={shiftName} onClose={() => setOpen(false)} />}
    </>
  )
}

function ShiftSharePanel({ eventId, shiftId, shiftName, onClose }: PanelProps) {
  const t = useTranslations("shareLink")
  const [link, setLink] = useState<AdminShiftLink | null>(null)
  const [error, setError] = useState<string | null>(null)
  // A failed save of the checkbox, said under it (not at the top of the panel).
  const [saveError, setSaveError] = useState<string | null>(null)
  const [message, setMessage] = useState("")
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const canShare = useNativeShare()
  const urlRef = useRef<HTMLSpanElement>(null)
  const id = useId()

  // The page's texts may be given again (a refresh): that must not ask for the link a second time.
  const said = useEffectEvent((key: "preparing" | "failed" | "ready" | "offline") => t(`shift.${key}`))
  useEffect(() => {
    let current = true
    // Said in the status region that is always there, then « Lien prêt. » (WCAG 4.1.3).
    announce(setMessage, said("preparing"))
    fetch(`/api/admin/events/${eventId}/shift-links`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shiftId }),
    })
      .then(async (res) => {
        const body = await res.json().catch(() => null)
        if (!res.ok) throw new Error(typeof body?.error === "string" ? body.error : said("failed"))
        return body as AdminShiftLink
      })
      .then((data) => { if (current) { setLink(data); setFailed(false); announce(setMessage, said("ready")) } })
      .catch((e: unknown) => {
        if (!current) return
        setMessage("")
        setError(e instanceof Error ? e.message : said("offline"))
      })
    return () => { current = false }
  }, [eventId, shiftId])

  function show(text: string, isFailure = false) {
    setFailed(isFailure)
    announce(setMessage, text)
  }

  async function copy() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      show(t("copied"))
    } catch {
      if (urlRef.current) window.getSelection()?.selectAllChildren(urlRef.current)
      show(t("copyFailed"), true)
    }
  }

  async function share() {
    if (!link) return
    try {
      await navigator.share({ url: link.url })
      show(t("shared"))
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") { setFailed(false); setMessage(""); return }
      show(t("shareFailed"), true)
    }
  }

  async function toggleAfterClose(checked: boolean) {
    if (!link || saving) return
    setSaving(true)
    setSaveError(null)
    // The box follows the click at once (its state is announced as the person sets it), and goes
    // back if the save fails.
    const previous = link
    setLink({ ...link, acceptsAfterClose: checked })
    try {
      const res = await fetch(`/api/admin/events/${eventId}/shift-links/${link.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptsAfterClose: checked }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok) {
        setLink(previous)
        setMessage("")
        setSaveError(typeof body?.error === "string" ? body.error : t("shift.saveFailed"))
        return
      }
      setLink(body as AdminShiftLink)
      show(checked
        ? t("shift.accepting")
        : t("shift.following"))
    } catch {
      setLink(previous)
      setMessage("")
      setSaveError(t("shift.saveOffline"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalShell title={t("shift.title")} onClose={onClose} panelClassName="max-w-lg" busy={saving}>
      <div className="space-y-4 text-sm text-gray-800">
        <p className="font-medium text-gray-900">{shiftName}</p>
        <p className="text-gray-700">
          {t("shift.hint")}
        </p>

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-800">{error}</div>
        )}

        {link && (
          <>
            <div className="space-y-1">
              <p className="font-medium text-gray-900">{t("shift.link")}</p>
              <span ref={urlRef} className="block break-all font-medium text-gray-900 select-all">{link.url}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void copy()} className={outlineButton}>{t("copy")}</button>
              {canShare && <button type="button" onClick={() => void share()} className={outlineButton}>{t("share")}</button>}
              <a
                href={`/api/admin/events/${eventId}/shift-links/${link.id}/qr?format=png&download=1`}
                download
                className={outlineButton}
              >
                {t.rich("shift.qr", { span: (chunks) => <span className="sr-only">{chunks}</span> })}
              </a>
            </div>

            <div>
              <label className="inline-flex items-start gap-2 text-sm text-gray-800 min-h-9 cursor-pointer">
                <input
                  type="checkbox"
                  checked={link.acceptsAfterClose}
                  onChange={(e) => void toggleAfterClose(e.target.checked)}
                  aria-disabled={saving || undefined}
                  aria-describedby={saveError ? `${id}-hint ${id}-error` : `${id}-hint`}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-500 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
                />
                {t("shift.accept")}
              </label>
              <p id={`${id}-hint`} className="text-xs text-gray-600 mt-1">
                {t("shift.acceptHint")}
              </p>
              {saveError && <p id={`${id}-error`} role="alert" className="text-sm text-red-800 mt-1">{saveError}</p>}
            </div>

            <p className="text-gray-700">{shiftShareRegistrationsText(link.registrations)}</p>
          </>
        )}

        <p role="status" className={message ? `text-sm ${failed ? "text-red-800" : "text-green-800"}` : "sr-only"}>{message}</p>
      </div>
    </ModalShell>
  )
}
