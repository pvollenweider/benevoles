// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { cache } from "react"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages, getTranslations } from "next-intl/server"
import { instantParts, shiftHours } from "@/i18n/format"
import { dayLabel } from "@/lib/spoken-time"
import { prisma } from "@/lib/prisma"
import { registrationToken } from "@/lib/token-vault"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { contactEmail } from "@/lib/site"
import { orgTimeZone } from "@/lib/time-zone"
import { waitlistOfferPageState } from "@/lib/waitlist-offer"
import EmailLinkPage from "@/components/public/EmailLinkPage"
import WaitlistOfferConfirm, { type WaitlistOfferDetails } from "@/components/public/WaitlistOfferConfirm"
import TooManyAttemptsNotice from "@/components/public/TooManyAttemptsNotice"
import { guardTokenLookup, pageClient } from "@/lib/token-page-guard"
import { TOO_MANY_ATTEMPTS } from "@/lib/too-many-attempts"

export const dynamic = "force-dynamic"

/** The offer's registration, or null when no registration has this token. */
function readOffer(token: string) {
  if (!token) return Promise.resolve(null)
  return prisma.registration.findFirst({
    where: registrationToken.where(token),
    select: {
      status: true,
      waitingExpiresAt: true,
      shift: { select: { label: true, date: true, startTime: true, endTime: true, requiresApproval: true } },
      event: { select: { title: true, organization: { select: { timeZone: true, ...ORG_LIFECYCLE_SELECT } } } },
    },
  })
}

/**
 * One read per request, shared by generateMetadata and the page. Read-only (#1044). A connection
 * that opened too many unknown links reads nothing; an unknown link counts one miss, once per view
 * (src/lib/token-page-guard.ts, "personal" family: the offer's token is the personal link).
 */
const loadOffer = cache(async (token: string) => {
  const guarded = await guardTokenLookup(await pageClient(), () => readOffer(token), (reg) => reg === null)
  if (guarded.blocked) return { state: TOO_MANY_ATTEMPTS, details: null }
  const reg = guarded.value
  const state = waitlistOfferPageState(reg, new Date(), orgLinksOpen(reg?.event.organization))
  const t = await getTranslations("waitlistOffer.page")
  const tCommon = await getTranslations("common")
  const hours = reg && shiftHours(reg.shift.startTime, reg.shift.endTime)
  const details: WaitlistOfferDetails | null = reg && hours && state === "offered"
    ? {
        eventTitle: reg.event.title,
        shiftLabel: reg.shift.label,
        // Shift dates are calendar days at midnight UTC.
        day: dayLabel(reg.shift.date.toISOString().slice(0, 10)),
        time: tCommon(hours.nextDay ? "timeRangeNextDay" : "timeRange", { start: hours.start, end: hours.end }),
        deadline: reg.waitingExpiresAt ? t("deadline", instantParts(reg.waitingExpiresAt, orgTimeZone(reg.event.organization))) : null,
        requiresApproval: reg.shift.requiresApproval,
      }
    : null
  return { state, details }
})

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params
  const { state } = await loadOffer(token)
  const title = state === TOO_MANY_ATTEMPTS
    ? (await getTranslations("common.tooManyAttempts"))("title")
    : (await getTranslations("waitlistOffer.page.views"))(`${state}.tab`)
  return { title, robots: { index: false, follow: false } }
}

/**
 * Where the waitlist offer email's link lands. Opening it changes nothing (#1044): mail scanners
 * open links, some run the page's scripts. The « Prendre la place » button accepts the offer
 * (POST /api/public/waitlist/[token]/confirm).
 */
export default async function WaitlistConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const { state, details } = await loadOffer(token)
  const locale = await getLocale()
  // Only this page's texts reach the browser.
  const { waitlistOffer, orgUnavailable, workload } = await getMessages()
  return (
    <EmailLinkPage>
      {state === TOO_MANY_ATTEMPTS
        ? <TooManyAttemptsNotice />
        : (
          <NextIntlClientProvider locale={locale} messages={{ waitlistOffer, orgUnavailable, workload }}>
            <WaitlistOfferConfirm token={token} state={state} details={details} contact={contactEmail()} />
          </NextIntlClientProvider>
        )}
    </EmailLinkPage>
  )
}
