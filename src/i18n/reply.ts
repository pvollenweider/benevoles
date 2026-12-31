// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"

export type ReplyTexts = ReturnType<typeof useTranslations<"replies">>

/**
 * What a route answered in words (src/lib/route-replies.ts): the page's own sentence for a code it
 * knows, else the server's, which is `french`. Null when the answer says nothing.
 */
export function replyText(data: { reply?: unknown; message?: unknown; error?: unknown } | null | undefined, t: ReplyTexts): { text: string; french: boolean } | null {
  const code = data?.reply
  if (typeof code === "string" && t.has(code as Parameters<ReplyTexts["has"]>[0])) return { text: t(code as Parameters<ReplyTexts>[0]), french: false }
  const said = data?.message ?? data?.error
  return typeof said === "string" && said ? { text: said, french: true } : null
}
