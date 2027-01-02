// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale, isFrench } from "@/i18n/current"
import { DEFAULT_LOCALE, isLocale, resolveLocale, type AppLocale } from "@/i18n/locales"
import { associationLanguages, offeredLanguages, publishedLanguages } from "@/i18n/offered-languages"
import { prisma } from "@/lib/prisma"
import { ORG_ACCOUNT_ROLE_WHERE } from "@/lib/permissions"

type Db = Pick<typeof prisma, "adminUser" | "volunteer">
/** What the association took during the beta, and its default language. */
type Association = { languages: readonly string[]; defaultLanguage?: string | null } | undefined
type Recipient = { locale?: string; volunteerId?: string | null; organizationId?: string | null; recipient: { email?: string | null } }

/**
 * The language of an email (#1981): the one its sender asks for (the answer to what the person just
 * did on a page), else the one the recipient keeps, in their account for an organiser, from their
 * sign-up or their personal page for a volunteer, else the association's default. Always French when
 * there is no other language.
 */
export async function recipientLanguage(email: Recipient, association: Association, db: Db = prisma): Promise<AppLocale> {
  if (isLocale(email.locale)) return email.locale
  const languages = publishedLanguages(association?.languages ?? [])
  if (!association || !languages.length || !email.organizationId) return DEFAULT_LOCALE
  return resolveLocale(languages, { chosen: await keptLanguage(email, email.organizationId, db), fallback: association.defaultLanguage })
}

async function keptLanguage(email: Recipient, organizationId: string, db: Db): Promise<string | null> {
  if (email.volunteerId) return (await db.volunteer.findFirst({ where: { id: email.volunteerId, organizationId }, select: { language: true } }))?.language ?? null
  const address = email.recipient.email
  if (!address) return null
  const sameAddress = { email: { equals: address, mode: "insensitive" as const }, organizationId }
  const organiser = await db.adminUser.findFirst({ where: { ...sameAddress, ...ORG_ACCOUNT_ROLE_WHERE }, select: { language: true } })
  // A sector leader is not always an organiser: they often signed up as a volunteer.
  return (organiser ?? (await db.volunteer.findFirst({ where: sameAddress, select: { language: true } })))?.language ?? null
}

/** The same for an email shown to the organiser before it goes: in its recipient's language. */
export const previewLanguage = (email: Recipient): Promise<AppLocale> =>
  recipientLanguage(email, email.organizationId ? associationLanguages({ id: email.organizationId }) : undefined)

/**
 * The language to keep with a volunteer who signs up now, for their next emails; nothing to change
 * where there is French only.
 */
export function signupLanguage(organizationId: string): { language?: string } {
  if (offeredLanguages({ id: organizationId }).length === 0) return {}
  return { language: isFrench() ? DEFAULT_LOCALE : currentLocale() }
}
