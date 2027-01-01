// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { ORG_LIFECYCLE_SELECT } from "@/lib/org-lifecycle"
import { prisma } from "@/lib/prisma"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { registrationToken } from "@/lib/token-vault"
import { keepVolunteerLanguage } from "@/lib/volunteer-language"

/** PUT: the language chosen on an event's personal page (src/lib/volunteer-language.ts). */
export async function PUT(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return keepVolunteerLanguage(req, (await params).token, async (token) => {
    const found = await prisma.registration.findFirst({
      where: { ...registrationToken.where(token), status: { in: [...LIVE_STATUSES] } },
      select: { volunteerId: true, event: { select: { organizationId: true, organization: { select: ORG_LIFECYCLE_SELECT } } } },
    })
    return found && { volunteerId: found.volunteerId, ...found.event }
  })
}
