"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { announce } from "@/lib/announce"

const linkClass =
  "inline-flex min-h-11 items-center text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const buttonClass =
  "inline-flex min-h-11 items-center text-sm font-medium border border-blue-600 text-blue-700 px-3 rounded-xl hover:bg-blue-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

export const CALENDAR_TITLE_ID = "calendar-title"

/**
 * « Mon calendrier » on the personal page (#961): the calendar subscription of the link, which the
 * volunteer's calendar app fetches again on its own (webcal:// link for the apps of this device,
 * the https address to copy for Google Agenda and other online calendars, behind a native
 * disclosure so the card stays short on a phone), and, with several
 * shifts, the one-off file of the whole planning (#480). The address only reads the confirmed
 * shifts: it is not the personal link. The copy result is shown and voiced through one status
 * region, always mounted; when the clipboard refuses, the address is selected and the message says
 * how to copy it by hand (a selection alone brings no copy menu on phones).
 */
export default function CalendarSubscribeCard({
  webcalUrl,
  httpsUrl,
  downloadHref,
  organizationName,
}: {
  webcalUrl: string
  httpsUrl: string
  downloadHref: string | null
  /** On the page of every registration: the card says every event and warns about a former per-event subscription (some calendar apps do not deduplicate). */
  organizationName?: string
}) {
  const t = useTranslations("calendar")
  const [message, setMessage] = useState("")
  const [failed, setFailed] = useState(false)
  const urlRef = useRef<HTMLSpanElement>(null)
  const paragraphs = organizationName === undefined ? [t("intro.event")] : [t("intro.organization", { organization: organizationName }), t("intro.duplicate")]

  function show(text: string, isFailure = false) {
    setFailed(isFailure)
    announce(setMessage, text)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(httpsUrl)
      show(t("online.copied"))
    } catch {
      if (urlRef.current) window.getSelection()?.selectAllChildren(urlRef.current)
      show(t("online.copyFailed"), true)
    }
  }

  return (
    <section aria-labelledby={CALENDAR_TITLE_ID} className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <h2 id={CALENDAR_TITLE_ID} className="text-sm font-semibold text-gray-900">{t("title")}</h2>
      {paragraphs.map((paragraph) => (
        <p key={paragraph} className="text-sm text-gray-700">{paragraph}</p>
      ))}

      <div>
        <a href={webcalUrl} aria-describedby="calendar-webcal-hint" className={linkClass}>
          {t("device.link")}
        </a>
        <p id="calendar-webcal-hint" className="text-xs text-gray-600">
          {t("device.hint")}
        </p>
      </div>

      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="size-1.5 shrink-0 -rotate-45 border-b border-r border-current group-open:rotate-45" />
          {t("online.title")}
        </summary>
        <div className="mt-2 space-y-2">
          <p className="text-sm text-gray-700">
            {t("online.steps")}
          </p>
          <p className="text-sm text-gray-700">
            {t.rich("online.address", {
              address: httpsUrl,
              url: (address) => <span ref={urlRef} translate="no" className="font-medium text-gray-900 break-all select-all">{address}</span>,
            })}
          </p>
          <p className="text-xs text-gray-600">
            {t("online.private")}
          </p>
          <button type="button" onClick={() => void copy()} className={buttonClass}>
            {t("online.copy")}
          </button>
          <p role="status" className={message ? `text-sm ${failed ? "text-red-800" : "text-green-800"}` : "sr-only"}>
            {message}
          </p>
        </div>
      </details>

      {downloadHref && (
        <div>
          <a href={downloadHref} download aria-describedby="calendar-download-hint" className={linkClass}>
            {t("file.link")}
          </a>
          <p id="calendar-download-hint" className="text-xs text-gray-600">
            {t("file.hint")}
          </p>
        </div>
      )}
    </section>
  )
}
