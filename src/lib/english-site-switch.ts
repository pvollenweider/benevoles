// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { keepEnglishSite } from "@/i18n/english-site"
import { logOperator } from "@/lib/operator-log"
import { prisma } from "@/lib/prisma"

/**
 * The operator's switch that publishes English (#1981), in the super admin space: the public site's
 * pages, and the choice of language for everyone in the application, at once and without a deploy.
 * Closed by default. Another server process learns of a
 * change within a minute (src/lib/offered-languages-data.ts). Server only (Prisma).
 */
const KEY = "site.english"

export async function readEnglishSite(db: Pick<typeof prisma, "platformSetting"> = prisma): Promise<boolean> {
  const row = await db.platformSetting.findUnique({ where: { key: KEY }, select: { value: true } })
  return (row?.value as { open?: boolean } | null)?.open === true
}

/** Opens or closes, and logs the decision with it. */
export async function setEnglishSite(open: boolean, actor: { id?: string | null; name?: string | null; email?: string | null } | undefined): Promise<boolean> {
  await prisma.$transaction(async (tx) => {
    await tx.platformSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value: { open }, updatedById: actor?.id ?? null },
      update: { value: { open }, updatedById: actor?.id ?? null },
    })
    await logOperator(tx, { action: open ? "english_site.opened" : "english_site.closed", actor, entityType: "Platform", entityId: KEY, target: "Anglais" })
  })
  keepEnglishSite(open)
  return open
}
