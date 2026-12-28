// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { cache } from "react"
import { headers } from "next/headers"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages, getTranslations } from "next-intl/server"
import EmailLinkPage from "@/components/public/EmailLinkPage"
import ReplacementCallPage from "@/components/public/ReplacementCallPage"
import TooManyAttemptsNotice from "@/components/public/TooManyAttemptsNotice"
import { loadReplacementCall, type ReplacementCall } from "@/lib/replacement-call-server"
import { resolveOrgSlug } from "@/lib/resolve-org"
import { contactEmail } from "@/lib/site"
import { guardTokenLookup, pageClient } from "@/lib/token-page-guard"

export const dynamic = "force-dynamic"

const GONE: ReplacementCall = { organizationId: null, state: "gone", details: null, contact: null, organizationName: null }

/** On an organisation's site, only that organisation's links; elsewhere, any. */
async function readCall(token: string): Promise<ReplacementCall> {
  const call = await loadReplacementCall(token, new Date())
  const orgSlug = (await headers()).get("x-org-slug")
  if (!orgSlug || call.organizationId === null) return call
  const site = (await resolveOrgSlug(orgSlug))?.org ?? null
  return site?.id === call.organizationId ? call : GONE
}

/** One read per request, shared by generateMetadata and the page; an unknown link counts one miss. */
const load = cache(async (token: string) => {
  const guarded = await guardTokenLookup(await pageClient(), () => readCall(token), (call) => call.organizationId === null)
  return guarded.blocked ? null : guarded.value
})

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const call = await load((await params).token)
  const title = call
    ? (await getTranslations("replacementCall.views"))(`${call.state}.tab`)
    : (await getTranslations("common.tooManyAttempts"))("title")
  return { title, robots: { index: false, follow: false }, referrer: "no-referrer" }
}

/**
 * Where the email of a replacement call lands (#1927). Opening it changes nothing: mail scanners
 * open links, some run the page's scripts. Only its buttons act (POST /api/public/remplacement/[token]).
 */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const call = await load(token)
  const locale = await getLocale()
  // Only this page's texts reach the browser.
  const { common, orgUnavailable, replacementCall } = await getMessages()
  return (
    <EmailLinkPage>
      {call
        ? (
          <NextIntlClientProvider locale={locale} messages={{ common, orgUnavailable, replacementCall }}>
            <ReplacementCallPage token={token} state={call.state} details={call.details} contact={call.contact} organizationName={call.organizationName} siteContact={contactEmail()} />
          </NextIntlClientProvider>
        )
        : <TooManyAttemptsNotice />}
    </EmailLinkPage>
  )
}
