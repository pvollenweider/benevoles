"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { announce } from "@/lib/announce"
import { requireTokenPath } from "@/lib/token-path"
import { choiceSaver, replacementPoolFailure, type ChoiceSaver, type ReplacementPoolFailure } from "@/lib/replacement-pool"

const ID = "replacement-pool"

/**
 * « Je peux dépanner » (#1927) on the personal page: the person's own agreement to be written to
 * when a place frees up, unchecked until they tick it, saved at once. Renders nothing while the
 * event doesn't offer it, or when the current choice can't be read (never a false « unchecked »).
 */
export default function ReplacementPoolCard({ token }: { token: string }) {
  const t = useTranslations("replacementPool")
  const [joined, setJoined] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<"joined" | "left" | "">("")
  const [failure, setFailure] = useState<ReplacementPoolFailure | "">("")
  const saver = useRef<ChoiceSaver | null>(null)
  const url = requireTokenPath("/api/public/registrations", token, "/replacement-pool")
  // The choice is the person's: read once, then saved through the link the page goes on with.
  const [firstUrl] = useState(url)
  const saveUrl = useRef(url)
  useEffect(() => { saveUrl.current = url }, [url])

  useEffect(() => {
    let live = true
    fetch(firstUrl).then((r) => (r.ok ? r.json() : null)).then((s: { available: boolean; joined?: boolean } | null) => {
      if (!live || !s?.available) return
      saver.current = choiceSaver(!!s.joined, async (value) => {
        try {
          return (await fetch(saveUrl.current, { method: value ? "PUT" : "DELETE", keepalive: true })).status
        } catch {
          return null
        }
      }, {
        saved: (value) => { if (live) { setBusy(false); announce(setDone, value ? "joined" : "left") } },
        failed: (code, back) => { if (live) { setBusy(false); setJoined(back); announce(setFailure, replacementPoolFailure(code)) } },
      })
      setJoined(!!s.joined)
    }).catch(() => {})
    // A choice taken back just before leaving must reach the server too.
    const leave = () => saver.current?.leave()
    window.addEventListener("pagehide", leave)
    return () => { live = false; window.removeEventListener("pagehide", leave) }
  }, [firstUrl])

  if (joined === null) return null

  function choose(value: boolean) {
    setJoined(value)
    setBusy(true)
    setDone("")
    setFailure("")
    saver.current?.want(value)
  }

  return (
    <section aria-labelledby={`${ID}-title`} className="bg-white border border-gray-200 rounded-2xl p-4 text-sm text-gray-800 space-y-2">
      <h2 id={`${ID}-title`} className="text-sm font-semibold text-gray-900">{t("title")}</h2>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
        <input
          type="checkbox"
          checked={joined}
          onChange={(e) => choose(e.target.checked)}
          aria-describedby={failure ? `${ID}-hint ${ID}-error` : `${ID}-hint`}
          className="mt-0.5 h-5 w-5 shrink-0 accent-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        />
        <span className="min-w-0 break-words">{t("label")}</span>
      </label>
      <p id={`${ID}-hint`} className="text-gray-700">{t("hint")}</p>
      {busy && <p aria-hidden="true" className="text-gray-700">{t("saving")}</p>}
      <p role="status" className={done ? "text-green-800" : "sr-only"}>{done && t(done)}</p>
      <p id={`${ID}-error`} role="alert" className={failure ? "text-red-700" : "sr-only"}>{failure && t(`failure.${failure}`)}</p>
    </section>
  )
}
