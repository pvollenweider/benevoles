// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import Link from "next/link"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages, getTranslations } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"
import { loadOrgPage } from "@/lib/org-personal-page-load"
import TooManyAttemptsNotice from "@/components/public/TooManyAttemptsNotice"
import OrgUnavailableNotice from "@/components/public/OrgUnavailableNotice"
import { orgUnavailableCopy } from "@/lib/org-lifecycle"
import LinkRequestForm from "@/components/LinkRequestForm"
import OrgPersonalPage from "@/components/public/OrgPersonalPage"

/** A token-bearing page: always rendered per request, never cached. */
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params
  const loaded = await loadOrgPage(token)
  const t = await getTranslations("orgPage")
  return {
    title: loaded.state === "ok" ? t("pageTitle", { organization: loaded.data.organization.name }) : loaded.state === "unavailable" ? (await getTranslations("orgUnavailable"))("title") : loaded.state === "blocked" ? (await getTranslations("common.tooManyAttempts"))("title") : t("invalid.title"),
    // A personal link is never indexed and never leaks its address through a referrer.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  }
}

export default async function OrgPersonalPageRoute({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const loaded = await loadOrgPage(token)

  if (loaded.state === "blocked") {
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-8">
        <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-6 sm:p-8">
          <TooManyAttemptsNotice />
        </div>
      </main>
    )
  }
  if (loaded.state === "unavailable") return <OrgUnavailableNotice audience="volunteer" contact={loaded.contact} copy={orgUnavailableCopy("volunteer", await getTranslations("orgUnavailable"))} />
  if (loaded.state === "invalid") {
    const t = await getTranslations("orgPage.invalid")
    const { linkRequest, replies } = await getMessages()
    return (
      <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-8">
        <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-8 text-center">
          <h1 className="text-lg font-semibold text-gray-900 mb-2">{t("title")}</h1>
          <p className="text-sm text-gray-700 mb-4">{t("text")}</p>
          <NextIntlClientProvider locale={await getLocale()} messages={{ linkRequest, replies }}>
            <LinkRequestForm variant="lost" />
          </NextIntlClientProvider>
          <Link href="/" className="inline-block mt-6 text-blue-700 text-sm underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("home")}
          </Link>
        </div>
      </main>
    )
  }
  // Only what the page reads. The page itself follows the organisation's default kind, and each
  // registration the kind of its own event (#2049).
  const { absence, calendar, common, footer, orgPage, registrationState, replies } = await eventMessages(loaded.data.organization.kind)
  const { withdrawal } = await eventMessages("benevolat")
  const activityWithdrawal = loaded.data.registrations.some((r) => r.event.kind === "activite") ? (await eventMessages("activite")).withdrawal : undefined
  return (
    <NextIntlClientProvider locale={await getLocale()} messages={{ absence, calendar, common, footer, orgPage, registrationState, replies, withdrawal }}>
      <OrgPersonalPage token={token} data={loaded.data} activityWithdrawal={activityWithdrawal} />
    </NextIntlClientProvider>
  )
}
