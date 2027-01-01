// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Apart from mcp-change-review.ts, which is on the server only: the review page's client component only needs this sentence.
import type { useTranslations } from "next-intl"

/** After applying: « Changements appliqués : 3 créneaux ajoutés, 2 modifiés. 3 emails envoyés. » */
export function appliedSentence(t: ReturnType<typeof useTranslations<"assistantProposal">>, r: { eventCreated?: boolean; created: number; edited: number; sectors: number; questions?: number; notified: number }): string {
  const changes = [
    r.created ? t("done.created", { count: r.created }) : null,
    r.edited ? t("done.edited", { count: r.edited }) : null,
    r.sectors ? t(r.eventCreated ? "done.sectors" : "done.sectorsChanged", { count: r.sectors }) : null,
    r.questions ? t("done.questions", { count: r.questions }) : null,
  ].filter((x): x is string => x !== null).join(", ")
  if (r.eventCreated) return changes ? t("done.eventWith", { changes }) : t("done.event")
  const applied = changes ? t("done.changes", { changes }) : t("done.nothing")
  return r.notified ? `${applied} ${t("done.mails", { count: r.notified })}` : applied
}
