// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Texts of the « this page did not start » notice (#1343, src/components/HydrationNotice.tsx):
 * what cannot be done yet, and what to do when the browser is too old. Plain words, no
 * « JavaScript »; « téléphone » because on an iPhone the browser is updated with the system.
 * Each page takes its own from the catalogue (`eventPage.notStarted`, `siteRequest.notStarted`).
 */
export type HydrationNoticeTexts = {
  lead: string
  text: string
  /** The link to the documentation: the title of its page. */
  guide: string
}

/** The documentation page the notice links to (content/guide/navigateurs-compatibles.md). */
export const HYDRATION_NOTICE_DOC_HREF = "/doc/navigateurs-compatibles"

/** The notice's id for the control it explains: its aria-describedby until the page has started. */
export function hydrationNoticeId(hydrated: boolean, id: string): string | undefined {
  return hydrated ? undefined : id
}
