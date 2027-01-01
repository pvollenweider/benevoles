// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import type { Metadata } from "next"
import { cache } from "react"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages, getTranslations } from "next-intl/server"
import { shiftHours } from "@/i18n/format"
import { contactEmail, siteName } from "@/lib/site"
import { isTokenShaped } from "@/lib/token-path"
import { loadShiftDeclineTarget, type ShiftDeclineLookup } from "@/lib/shift-decline-read"
import {
  shiftDeclineDay, shiftDeclineSecretFromSegment, shiftDeclineShiftName,
} from "@/lib/shift-declines"
import { guardTokenLookup, pageClient } from "@/lib/token-page-guard"
import { orgUnavailableCopy } from "@/lib/org-lifecycle"
import EmailLinkPage from "@/components/public/EmailLinkPage"
import ShiftDeclineConfirm from "@/components/public/ShiftDeclineConfirm"
import OrgUnavailableNotice from "@/components/public/OrgUnavailableNotice"
import TooManyAttemptsNotice from "@/components/public/TooManyAttemptsNotice"

export const dynamic = "force-dynamic"

type ParamsPromise = Promise<{ kind: string; token: string; shiftId: string }>

/**
 * One decision per request, shared by generateMetadata and the page. A connection that opened too
 * many unknown links is answered before the link's shape, its organisation or anything else is
 * checked; a malformed or unknown link counts one miss, once per view (src/lib/token-page-guard.ts).
 * Its POST routes have no failed-lookup counter of their own: the page counts in the "personal"
 * family, the closest one (both secrets are links sent by email to one person).
 */
const loadDecline = cache(async (segment: string, token: string, shiftId: string) => {
  const client = await pageClient()
  const secret = shiftDeclineSecretFromSegment(segment)
  const malformed = !secret || !isTokenShaped(token) || !isTokenShaped(shiftId)
  const guarded = await guardTokenLookup(
    client,
    async (): Promise<ShiftDeclineLookup> => malformed
      ? { kind: "invalid" }
      : loadShiftDeclineTarget({ secret, token, shiftId, orgSlug: client.headers.get("x-org-slug") }),
    (lookup) => lookup.kind === "invalid",
  )
  if (guarded.blocked) return { blocked: true as const }
  return { blocked: false as const, secret: malformed ? null : secret, lookup: guarded.value }
})

export async function generateMetadata({ params }: { params: ParamsPromise }): Promise<Metadata> {
  const { kind, token, shiftId } = await params
  const view = await loadDecline(kind, token, shiftId)
  const state = view.blocked ? (await getTranslations("common.tooManyAttempts"))("title") : (await getTranslations("shiftDecline"))("tab")
  return { title: `${state} — ${siteName()}`, robots: { index: false, follow: false } }
}

/**
 * The page a « Je ne peux pas » link of the open-shifts email opens (#1303): it names the shift
 * and asks for one confirmation. Reading it changes nothing (a mail scanner opening the link
 * answers for nobody); only the button's POST records the answer. The same page serves the two
 * existing secrets, the invitation and the personal link, and each refusal has its own clear
 * message: unknown link, closed organisation, deleted, cancelled, full, past shift, or a shift
 * the member already holds.
 */
export default async function ShiftDeclinePage({ params }: { params: ParamsPromise }) {
  const { kind: segment, token, shiftId } = await params
  const view = await loadDecline(segment, token, shiftId)
  if (view.blocked) {
    return (
      <EmailLinkPage>
        <TooManyAttemptsNotice />
      </EmailLinkPage>
    )
  }
  const { secret, lookup } = view
  if (lookup.kind === "org_unavailable") {
    return <OrgUnavailableNotice audience="volunteer" contact={contactEmail()} copy={orgUnavailableCopy("volunteer", await getTranslations("orgUnavailable"))} />
  }

  const locale = await getLocale()
  // Only this page's texts reach the browser.
  const { common, shiftDecline } = await getMessages()
  const tCommon = await getTranslations("common")
  const target = lookup.kind === "invalid" ? null : lookup.target
  const shift = target?.shift
  const { nextDay, ...hours } = shift ? shiftHours(shift.startTime, shift.endTime) : { nextDay: false }

  return (
    <EmailLinkPage>
      <NextIntlClientProvider locale={locale} messages={{ common, shiftDecline }}>
        <ShiftDeclineConfirm
          secret={secret ?? "invitation"}
          token={token}
          shiftId={shiftId}
          state={target?.state.kind ?? "invalid"}
          eventTitle={target?.eventTitle}
          organizationName={target?.organizationName}
          shiftName={shift ? shiftDeclineShiftName(shift) : undefined}
          shiftDay={shift ? shiftDeclineDay(shift.date) : undefined}
          shiftHours={shift ? tCommon(nextDay ? "timeRangeNextDay" : "timeRange", hours) : undefined}
          declinedOn={target?.declinedAt ? dateText(target.declinedAt, currentLocale(), { timeZone: target.timeZone, day: "numeric", month: "long", year: "numeric" }) : undefined}
        />
      </NextIntlClientProvider>
    </EmailLinkPage>
  )
}
