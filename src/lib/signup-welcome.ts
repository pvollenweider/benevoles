// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { englishSiteOpen } from "@/i18n/published-languages"
import { docUnitHref } from "./doc-href"
import { localHref } from "./site-texts"

/**
 * The guide pages the welcome email points a new organiser to, once their address is confirmed
 * (self-service sign-up, #810): in reading order, the quickstart first. Labels are the pages'
 * own titles, in both languages; a test checks each one against its guide.
 */
export const WELCOME_DOC_LINKS = [
  { slug: "creer-son-premier-evenement", label: "Créer son premier événement", english: "Create your first event" },
  { slug: "premiers-pas", label: "Premiers pas", english: "First steps" },
  { slug: "personnaliser-l-organisation", label: "Personnaliser l'organisation", english: "Customise your organisation" },
  { slug: "partager-le-lien", label: "Partager le lien de l'événement", english: "Share the event link" },
  { slug: "questions-frequentes-organisateurs", label: "Questions fréquentes des organisateurs", english: "Organisers' questions" },
] as const

/** Where a new organiser asks a question. */
export const WELCOME_HELP_SLUG = "aide-et-retours"

/** The welcome links as absolute addresses on this instance, each under the title of the page it opens. */
export function welcomeDocLinks(baseUrl: string): { label: string; url: string }[] {
  return WELCOME_DOC_LINKS.map((l) => {
    const french = docUnitHref(l.slug)
    const href = englishSiteOpen() ? localHref(french) : french
    return { label: href === french ? l.label : l.english, url: `${baseUrl}${href}` }
  })
}
