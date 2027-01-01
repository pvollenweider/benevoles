// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { keepOfferedLanguages, onLanguageLookup } from "@/i18n/offered-languages"
import { keepEnglishSite } from "@/i18n/english-site"
import { readEnglishSite } from "@/lib/english-site-switch"
import { prisma } from "@/lib/prisma"
import { reportError } from "@/lib/report-error"

/** Another server process learns of a change after this delay at most; the one that made it, at once. */
export const LANGUAGES_MAX_AGE_MS = 60_000

/** The associations that offer a language besides French, read for the proxy. Few rows: a beta option. */
export async function loadOfferedLanguages(db: Pick<typeof prisma, "organization"> = prisma): Promise<void> {
  keepOfferedLanguages(await db.organization.findMany({ where: { active: true, languages: { isEmpty: false } }, select: { id: true, slug: true, languages: true, defaultLanguage: true, events: { where: { language: { not: null } }, select: { slug: true, language: true } } } }))
}

/** Loads the list, then again in the background once it is a minute old and a page needs it. */
export async function startOfferedLanguages(now: () => number = Date.now): Promise<void> {
  let loadedAt = now()
  const load = async () => {
    loadedAt = now()
    try {
      await loadOfferedLanguages()
      keepEnglishSite(await readEnglishSite())
    } catch (error) {
      // The list stays as it was: the pages keep their language, or French when it was never read.
      reportError("offered-languages")(error)
    }
  }
  onLanguageLookup(() => {
    if (now() - loadedAt >= LANGUAGES_MAX_AGE_MS) void load()
  })
  await load()
}
