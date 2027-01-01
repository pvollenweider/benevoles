// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { lookupOrgLink, type OrgLinkDb } from "@/lib/org-link"
import { prisma } from "@/lib/prisma"
import { keepVolunteerLanguage } from "@/lib/volunteer-language"

/** PUT: the language chosen on « Mes inscriptions » (src/lib/volunteer-language.ts). */
export async function PUT(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return keepVolunteerLanguage(req, (await params).token, async (token) => {
    const found = await lookupOrgLink(prisma as unknown as OrgLinkDb, token)
    return found && { volunteerId: found.id, organizationId: found.organizationId, organization: found.organization }
  })
}
