"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import Link from "next/link"
import type { ReactNode, RefObject } from "react"

/** What the volunteer would receive: nothing was registered. */
export type EventPreview = { confirmationMessage: string | null; subject: string; html: string; waitlistedShiftIds: string[] }

/** Above the public page shown to an organiser (#370): what it is, and the way back. */
export function EventPreviewBanner({ published, adminEventUrl, helpLink }: { published: boolean; adminEventUrl: string; helpLink?: ReactNode }) {
  const t = useTranslations("eventPreview")
  return (
    <div className="bg-amber-50 border-b border-amber-300 px-4 py-3 text-sm text-amber-950">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 flex-wrap">
        <p>
          {t.rich(published ? "banner.published" : "banner.draft", { strong: (chunks) => <strong>{chunks}</strong> })}
        </p>
        <div className="flex items-center gap-x-4 gap-y-1 flex-wrap">
          <Link href={adminEventUrl} className="font-medium underline underline-offset-2">{t("banner.back")}</Link>
          {helpLink}
        </div>
      </div>
    </div>
  )
}

/** After the form of the preview: the message and the email a volunteer would get. */
export function EventPreviewResult({ result, headingRef, onBack }: { result: EventPreview; headingRef: RefObject<HTMLHeadingElement | null>; onBack: () => void }) {
  const t = useTranslations("eventPreview")
  return (
    <section aria-labelledby="preview-result-heading" className="bg-white border border-amber-300 rounded-2xl p-5 space-y-4">
      <h2 id="preview-result-heading" tabIndex={-1} ref={headingRef} className="text-lg font-semibold text-gray-900 focus:outline-none">
        {t("result.title")}
      </h2>
      {result.waitlistedShiftIds.length > 0 && (
        <p className="text-sm text-amber-950">
          {t("result.full", { count: result.waitlistedShiftIds.length })}
        </p>
      )}
      <div>
        <h3 className="text-sm font-semibold text-gray-900">{t("result.message")}</h3>
        <p className="text-sm text-gray-700 mt-1 whitespace-pre-line">
          {result.confirmationMessage || t("result.noMessage")}
        </p>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-gray-900">{t("result.email", { subject: result.subject })}</h3>
        <iframe
          title={t("result.frame", { subject: result.subject })}
          srcDoc={result.html}
          sandbox=""
          className="mt-2 w-full h-[70vh] max-h-[32rem] border border-gray-200 rounded-xl bg-white"
        />
        <p className="text-xs text-gray-600 mt-1">{t("result.link")}</p>
      </div>
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-medium text-blue-700 underline underline-offset-2"
      >
        {t("result.back")}
      </button>
    </section>
  )
}
