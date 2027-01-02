// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { DocRole } from "@/lib/doc-units"
import { localHref } from "@/lib/site-texts"

/**
 * The « Questions fréquentes » block at the top of a guide's page (src/app/doc/RoleGuide.tsx): the
 * four questions each audience asks most, written as the reader would ask them (« tu » for
 * volunteers, « vous » for organisers), each linked to the unit that answers it and, when the
 * answer is a section of that unit, to the section's heading. A test checks that every target unit
 * exists, is for that role and renders that heading id (src/lib/__tests__/doc-faq.test.ts).
 */
/**
 * The id of the « Questions fréquentes » block on a guide's page, the target of the filter's empty
 * state. Not « questions-frequentes »: that old anchor of both guides now leads to their FAQ unit
 * (legacy), and an id still on the page would keep it there.
 */
export const DOC_FAQ_HEADING_ID = "faq-du-guide"

/** `question`: its sentence, `siteGuides.faq` of the catalogue. */
export type DocFaqItem = { question: "change" | "cancel" | "lostLink" | "reminder" | "full" | "lastYear" | "byHand" | "missing"; unit: string; heading?: string }

export const DOC_FAQ: Record<DocRole, readonly DocFaqItem[]> = {
  benevole: [
    { question: "change", unit: "ma-page-personnelle", heading: "changer-de-creneau" },
    { question: "cancel", unit: "ma-page-personnelle", heading: "annuler-un-creneau" },
    { question: "lostLink", unit: "lien-personnel", heading: "je-n-ai-plus-le-lien-vers-mes-inscriptions" },
    { question: "reminder", unit: "rappels", heading: "je-ne-veux-pas-oublier-mon-creneau-le-jour-j" },
  ],
  admin: [
    { question: "full", unit: "liste-d-attente", heading: "un-poste-est-complet-mais-j-ai-encore-des-demandes-je-perds-ces-benevoles" },
    { question: "lastYear", unit: "dupliquer-un-evenement" },
    { question: "byHand", unit: "suivre-les-inscriptions", heading: "ajouter-quelqu-un-a-la-main" },
    { question: "missing", unit: "ou-manque-t-il-du-monde" },
  ],
}

/** Where a question of the block leads: `/doc/<unit>`, at the heading when it has one, in the language of the page. */
export function docFaqHref(item: DocFaqItem): string {
  return localHref(`/doc/${item.unit}${item.heading ? `#${item.heading}` : ""}`)
}
