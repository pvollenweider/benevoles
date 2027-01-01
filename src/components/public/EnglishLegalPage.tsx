// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import JsonLd from "@/components/public/JsonLd"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import { publicPage } from "@/lib/doc-pages"
import { INACTIVITY_MONTHS } from "@/lib/org-inactivity"
import { FINAL_NOTICE_DAYS, MIN_DEACTIVATION_DAYS, REMINDER_GAP_DAYS } from "@/lib/org-inactivity-steps"
import { REACTIVATION_LINK_HOURS } from "@/lib/org-reactivation"
import { PAST_EVENT_NOTICE_DAYS, PAST_EVENT_RETENTION_YEARS } from "@/lib/past-event-retention"
import { renderPublicSource } from "@/lib/public-content"
import { RETENTION_DAYS } from "@/lib/retention"
import { IP_MAX_DAYS } from "@/lib/signup-blocklist"
import { publicPageJsonLd } from "@/lib/structured-data"
import { apexBaseUrl } from "@/lib/urls"

/** The periods the French page reads from the code, written `{{name}}` in the English Markdown. */
export const LEGAL_VALUES: Readonly<Record<string, number>> = { ...RETENTION_DAYS, IP_MAX_DAYS, INACTIVITY_MONTHS, FINAL_NOTICE_DAYS, MIN_DEACTIVATION_DAYS, REMINDER_GAP_DAYS, REACTIVATION_LINK_HOURS, PAST_EVENT_NOTICE_DAYS, PAST_EVENT_RETENTION_YEARS }

/** The text with its periods filled in; an unknown name is an error, never a hole in a legal text. */
export const withLegalValues = (text: string): string =>
  text.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    if (!Object.hasOwn(LEGAL_VALUES, name)) throw new Error(`Unknown period in a legal text: ${name}`)
    return String(LEGAL_VALUES[name])
  })

/** The privacy policy and the terms in English (#1981), from content/en/legal/. */
export default function EnglishLegalPage({ path }: { path: string }) {
  const page = publicPage(path)
  if (!page.source) throw new Error(`No English text for ${path}`)
  const { title, html } = renderPublicSource(page.source, page.title)
  return (
    <>
      <JsonLd data={publicPageJsonLd(path, apexBaseUrl(), [], loadDocLastmod())} />
      <h1>{title}</h1>
      <div dangerouslySetInnerHTML={{ __html: withLegalValues(html) }} />
    </>
  )
}
