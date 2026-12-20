// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { prisma } from "@/lib/prisma"
import { isReservedOrgSlug } from "@/lib/org-subdomain"
import { slugify } from "@/lib/signup"

/*
 * The subdomain of a new organisation, for the self-service sign-up and the super admin's creation
 * alike (#1791). Server only (reads through the client it is given).
 */

/** A free subdomain for the name: suffixed like a taken one when reserved (« medias » …). */
export async function uniqueOrgSlug(name: string, db: Pick<typeof prisma, "organization" | "orgSlugHistory">): Promise<string> {
  const base = slugify(name) || "association"
  let slug = base
  let suffix = 1
  // A slug an organisation used to have stays reserved to it (the settings route refuses it too):
  // handing it to a new sign-up would send the old public links and QR codes to a stranger.
  while (
    isReservedOrgSlug(slug)
    || (await db.organization.findUnique({ where: { slug }, select: { id: true } }))
    || (await db.orgSlugHistory.findFirst({ where: { slug }, select: { id: true } }))
  ) {
    slug = `${base}-${suffix++}`
  }
  return slug
}
