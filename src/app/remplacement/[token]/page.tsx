// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { cache } from "react"
import { headers } from "next/headers"
import ReplacementCallPage from "@/components/public/ReplacementCallPage"
import TooManyAttemptsNotice from "@/components/public/TooManyAttemptsNotice"
import { loadReplacementCall, type ReplacementCall } from "@/lib/replacement-call-server"
import { REPLACEMENT_TITLES } from "@/lib/replacement-call"
import { resolveOrgSlug } from "@/lib/resolve-org"
import { contactEmail } from "@/lib/site"
import { guardTokenLookup, pageClient } from "@/lib/token-page-guard"
import { TOO_MANY_ATTEMPTS } from "@/lib/too-many-attempts"

export const dynamic = "force-dynamic"

const GONE: ReplacementCall = { organizationId: null, state: "gone", details: null, contact: null }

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
  return { title: REPLACEMENT_TITLES[call ? call.state : TOO_MANY_ATTEMPTS], robots: { index: false, follow: false }, referrer: "no-referrer" }
}

/**
 * Where the email of a replacement call lands (#1927). Opening it changes nothing: mail scanners
 * open links, some run the page's scripts. Only its buttons act (POST /api/public/remplacement/[token]).
 */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const call = await load(token)
  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-8">
      <div className="max-w-md w-full min-w-0 bg-white rounded-2xl border border-gray-200 p-6 sm:p-8">
        {call
          ? <ReplacementCallPage token={token} state={call.state} details={call.details} contact={call.contact} siteContact={contactEmail()} />
          : <TooManyAttemptsNotice />}
      </div>
    </main>
  )
}
