// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { ENGLISH, LANGUAGE_NAMES, OFFERED_LANGUAGES, type Language } from "@/i18n/locales"
import { keepPublishedLanguages } from "@/i18n/published-languages"
import { logOperator } from "@/lib/operator-log"
import { prisma } from "@/lib/prisma"

/**
 * The operator's switch that publishes a language (#1981), in the super admin space: the choice of
 * this language for everyone in the application and, for English, the public site's pages, at once
 * and without a deploy. Closed by default. Another server process learns of a change within a minute
 * (src/lib/offered-languages-data.ts). Server only (Prisma).
 */
const keyOf = (language: Language): string => (language === ENGLISH ? "site.english" : `language.${language}`)

export async function readPublishedLanguages(db: Pick<typeof prisma, "platformSetting"> = prisma): Promise<Language[]> {
  const rows = await db.platformSetting.findMany({ where: { key: { in: OFFERED_LANGUAGES.map(keyOf) } }, select: { key: true, value: true } })
  const open = new Set(rows.filter((r) => (r.value as { open?: boolean } | null)?.open === true).map((r) => r.key))
  return OFFERED_LANGUAGES.filter((l) => open.has(keyOf(l)))
}

/** Publishes or withdraws a language, and logs the decision with it. */
export async function setLanguagePublished(language: Language, open: boolean, actor: { id?: string | null; name?: string | null; email?: string | null } | undefined): Promise<boolean> {
  const key = keyOf(language)
  const english = language === ENGLISH
  await prisma.$transaction(async (tx) => {
    await tx.platformSetting.upsert({
      where: { key },
      create: { key, value: { open }, updatedById: actor?.id ?? null },
      update: { value: { open }, updatedById: actor?.id ?? null },
    })
    await logOperator(tx, { action: `${english ? "english_site" : "language"}.${open ? "opened" : "closed"}`, actor, entityType: "Platform", entityId: key, target: english ? "Anglais" : LANGUAGE_NAMES[language] })
  })
  keepPublishedLanguages(await readPublishedLanguages())
  return open
}
