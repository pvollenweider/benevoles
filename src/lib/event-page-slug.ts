// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"

const say = frenchAnswers("eventAnswers")

/** Reserved first path segments under /<eventSlug> so event pages do not shadow static routes. */
export const RESERVED_EVENT_PAGE_SLUGS: ReadonlySet<string> = new Set([
  "success",
])

/** Whether an event page slug collides with a reserved route under /<eventSlug>. */
export function isReservedEventPageSlug(slug: string): boolean {
  return RESERVED_EVENT_PAGE_SLUGS.has(slug.trim().toLowerCase())
}

/** Refusal message when an event page slug is reserved. */
export function reservedEventPageSlugError(slug: string): string {
  return say("address.pageReserved", { slug })
}
