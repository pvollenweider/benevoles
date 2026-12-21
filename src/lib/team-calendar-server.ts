// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// AdminUser and Organization are not tenant-scoped models: every read and write below names the
// account and its organisation.
import { randomBytes } from "node:crypto"
import { prisma } from "./prisma"
import { calendarFeedKeyFromEnv, teamCalendarFeedToken, teamCalendarFeedUrls } from "./calendar-feed"
import { orgBaseUrl } from "./urls"

/**
 * The organisers' calendar address of one account (#1938), or null when it has none (or the
 * server has no calendar key). Read on the account page, made again from the stored value.
 */
export async function teamCalendarAddress(adminUserId: string, organizationId: string): Promise<{ https: string; webcal: string } | null> {
  const key = calendarFeedKeyFromEnv()
  if (!key) return null
  const admin = await prisma.adminUser.findFirst({
    where: { id: adminUserId, organizationId },
    select: { calendarFeedNonce: true, organization: { select: { slug: true } } },
  })
  if (!admin?.calendarFeedNonce || !admin.organization) return null
  return teamCalendarFeedUrls(orgBaseUrl(admin.organization.slug), teamCalendarFeedToken(adminUserId, organizationId, admin.calendarFeedNonce, key))
}

export type TeamCalendarAction = "create" | "stop"

/**
 * « Créer l'adresse » / « Nouvelle adresse » (a new value: the previous address stops) and
 * « Arrêter » (no value: no address). Only the account's own row, in its own organisation.
 */
export async function setTeamCalendar(adminUserId: string, organizationId: string, action: TeamCalendarAction): Promise<{ https: string; webcal: string } | null | "not_found"> {
  const nonce = action === "create" ? randomBytes(24).toString("base64url") : null
  const { count } = await prisma.adminUser.updateMany({ where: { id: adminUserId, organizationId }, data: { calendarFeedNonce: nonce } })
  if (count === 0) return "not_found"
  return action === "create" ? teamCalendarAddress(adminUserId, organizationId) : null
}
