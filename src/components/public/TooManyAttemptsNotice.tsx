// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"

/** What happened, what to do, what to do when it cannot wait. */
const PARAGRAPHS = ["what", "next", "urgent"] as const

/**
 * « Réessaie dans une heure » on a page a personal link opens (src/lib/token-page-guard.ts): a server
 * component, in the page's HTML from the start. The tab title and the heading carry the message:
 * no live region, no focus move, no timer, nothing to click. Rendered inside the page's own card.
 */
export default function TooManyAttemptsNotice() {
  const t = useTranslations("common.tooManyAttempts")
  return (
    <>
      <h1 className="text-xl font-bold text-gray-900 mb-2 break-words">{t("title")}</h1>
      {PARAGRAPHS.map((key, i) => (
        <p key={key} className={`text-sm text-gray-700 break-words${i > 0 ? " mt-3" : ""}`}>{t(key)}</p>
      ))}
    </>
  )
}
