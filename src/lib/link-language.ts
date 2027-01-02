// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { associationLanguages, offeredLanguages } from "@/i18n/offered-languages"
import { prisma } from "./prisma"
import type { ClientHeaders } from "./rate-limit"
import { reportError } from "./report-error"
import { shiftDeclineSecretFromSegment } from "./shift-declines"
import { hashToken } from "./token-hash"
import { isTokenShaped } from "./token-path"
import { tokenLookupsBlocked, type TokenFamily } from "./token-rate-limit"
import { orgLinkTokenWhere } from "./org-link"
import { registrationToken } from "./token-vault"

/**
 * The language of a personal link (#1981): the one of the person it belongs to, which their emails
 * already use, else the one of the event. Without it, whoever signed up on a page in English
 * and received an email in English would find their own page in French.
 */
type Found = { volunteer?: { language: string | null; organizationId: string | null } | null; event?: { language: string | null } | null } | null
type Read = (token: string) => Promise<Found>

const volunteer = { select: { language: true, organizationId: true } } as const
const event = { select: { language: true } } as const

const ofRegistration: Read = (token) => prisma.registration.findFirst({ where: registrationToken.where(token), select: { volunteer, event } })
const ofInvitation: Read = (token) => prisma.memberInvite.findFirst({ where: { tokenHash: hashToken(token) }, select: { volunteer, event } })
const ofPerson: Read = async (token) => ({ volunteer: await prisma.volunteer.findFirst({ where: orgLinkTokenWhere(token), select: volunteer.select }) })
const ofAvailability: Read = (token) => prisma.availabilityRequest.findUnique({ where: { tokenHash: hashToken(token) }, select: { volunteer, event } })
const ofConfirmation: Read = (token) => prisma.signupConfirmation.findUnique({ where: { tokenHash: hashToken(token) }, select: { volunteer, event } })
const ofReplacement: Read = async (token) => {
  const link = await prisma.replacementCallLink.findUnique({ where: { tokenHash: hashToken(token) }, select: { event, poolMember: { select: { volunteer } } } })
  return link && { volunteer: link.poolMember.volunteer, event: link.event }
}

/** First part of a page's address, or of its API below /api/public. */
const READS: Readonly<Record<string, [Read, TokenFamily?]>> = {
  my: [ofRegistration],
  registrations: [ofRegistration],
  waitlist: [ofRegistration],
  "mes-inscriptions": [ofPerson],
  "member-invite": [ofInvitation],
  disponibilites: [ofAvailability, "availability"],
  availability: [ofAvailability, "availability"],
  confirmation: [ofConfirmation],
  confirmations: [ofConfirmation],
  remplacement: [ofReplacement],
}

/** What to read for an address, or null when it holds no personal link. Exported for tests. */
export function personalLinkOf(pathname: string): { read: Read; token: string; family: TokenFamily } | null {
  const [first, second, third] = pathname.replace(/^\/api\/public(?=\/)/, "").split("/").slice(1)
  if (first === "ne-peux-pas") {
    const secret = shiftDeclineSecretFromSegment(second)
    return secret && isTokenShaped(third) ? { read: secret === "invitation" ? ofInvitation : ofRegistration, token: third, family: "personal" } : null
  }
  const known = Object.hasOwn(READS, first ?? "") ? READS[first] : undefined
  // « J'ai perdu mon lien » has an address of its own beside the links.
  if (!known || !isTokenShaped(second) || (first === "registrations" && second === "link")) return null
  return { read: known[0], token: second, family: pathname.endsWith("/calendar.ics") ? "calendar" : known[1] ?? "personal" }
}

/**
 * Read by the proxy, only where the association has several languages and the person chose none
 * on this browser. A connection that used up its unknown links learns nothing here either: the
 * language of the answer would tell a valid link from an unknown one. A failure never stops a page.
 */
export async function linkLanguage(pathname: string, orgSlug: string | null, client: ClientHeaders): Promise<string | null> {
  const association = associationLanguages({ slug: orgSlug })
  const link = association && personalLinkOf(pathname)
  if (!association || !link || offeredLanguages({ slug: orgSlug }).length === 0) return null
  try {
    if (await tokenLookupsBlocked(client, undefined, link.family)) return null
    const found = await link.read(link.token)
    if (found?.volunteer?.organizationId !== association.id) return null
    return found.volunteer.language ?? found.event?.language ?? null
  } catch (error) {
    reportError("link-language")(error)
    return null
  }
}
