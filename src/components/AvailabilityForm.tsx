"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { replyText } from "@/i18n/reply"
import { useState } from "react"
import AvailabilityFields, { type AvailabilityTexts } from "./AvailabilityFields"
import { AVAILABILITY_NOTE_MAX, AVAILABILITY_PERIODS, type AvailabilityPeriod } from "@/lib/availability"
import { announce } from "@/lib/announce"
import { requireTokenPath } from "@/lib/token-path"

type Props = { token: string; initialPeriods: string[]; initialNote: string | null }

/** « Mes disponibilités » on the personal page (#402): saved on demand, told when done. */
export default function AvailabilityForm({ token, initialPeriods, initialNote }: Props) {
  const t = useTranslations("myPage.availability")
  const tReplies = useTranslations("replies")
  const ownLang = frenchLang(useLocale())
  const texts: AvailabilityTexts = {
    usually: t("usually"),
    optional: t("optional"),
    period: { morning: t("period.morning"), afternoon: t("period.afternoon"), evening: t("period.evening") },
    except: t("except"),
    exceptHint: (length) => t("exceptHint", { length: String(length), max: String(AVAILABILITY_NOTE_MAX) }),
  }
  const [periods, setPeriods] = useState<AvailabilityPeriod[]>(initialPeriods as AvailabilityPeriod[])
  const [note, setNote] = useState(initialNote ?? "")
  const [saved, setSaved] = useState({ periods: initialPeriods, note: initialNote ?? "" })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** The failure is a sentence of the server: French. */
  const [frenchFailure, setFrenchFailure] = useState(false)
  const dirty = periods.join(",") !== saved.periods.join(",") || note.trim() !== saved.note.trim()

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setError(null)
    setMessage(null)
    // The button stays usable: pressing it with nothing changed says so instead of doing nothing.
    if (!dirty) { announce(setMessage, t("unchanged")); return }
    setSaving(true)
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, "/availability"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availabilityPeriods: periods, availabilityNote: note.trim() || null }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const said = replyText(data, tReplies)
        setFrenchFailure(!!said?.french)
        setError(said?.text ?? t("failed"))
        return
      }
      setSaved({ periods, note: note.trim() })
      const chosen = AVAILABILITY_PERIODS.filter((p) => periods.includes(p.id)).map((p) => texts.period[p.id]).join(", ")
      const availability = [chosen, note.trim()].filter(Boolean).join(" · ")
      setMessage(availability ? t("saved", { availability }) : t("cleared"))
    } catch {
      setFrenchFailure(false)
      setError(t("failed"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-gray-900">{t("title")}</h2>
        <p className="text-xs text-gray-600 mt-0.5">{t("text")}</p>
      </div>
      <AvailabilityFields periods={periods} note={note} texts={texts} onChange={(v) => { setPeriods(v.periods); setNote(v.note) }} />
      <div role="status" aria-live="polite" className={message ? "text-sm text-green-800" : "sr-only"}>{message}</div>
      {error && <p role="alert" lang={frenchFailure ? ownLang : undefined} className="text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        aria-disabled={saving}
        className="text-sm font-medium px-4 py-2 rounded-lg border border-gray-300 text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        {saving ? t("saving") : t("save")}
      </button>
    </form>
  )
}
