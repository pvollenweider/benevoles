// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getTranslations } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"
import { kindOfPersonalLink } from "@/lib/event-kind-server"
import { VOLUNTEER_MANIFEST_PATH } from "@/lib/volunteer-manifest"

// The page is a client component: its title comes from here, the name the emails' buttons and the
// guides give it (#1099). A personal page is never indexed. The web app manifest (#593) is linked
// from this page only: it is the one page of the site meant to be installed, and its manifest has
// no start address, so the installed app opens the page it was installed from (see
// src/lib/volunteer-manifest.ts). The Home Screen name on iPhone comes from appleWebApp.title.
export async function generateMetadata(): Promise<Metadata> {
  const title = (await getTranslations("myPage.page"))("title")
  return { title, robots: { index: false }, manifest: VOLUNTEER_MANIFEST_PATH, appleWebApp: { title } }
}

/** Only the texts the page reads, for the kind of its event (#2049). */
export default async function MyRegistrationsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  const { calendar, common, footer, linkRequest, missionBrief, myAnswers, myPage, myWorkload, orgUnavailable, push, registrationState, replies, replacementPool, rhythm, series, shiftInfo, shiftRoster, shiftSwaps, signupErrors, signupFields, teamNotes, waitlistSteps, withdrawal, workload } = await eventMessages(await kindOfPersonalLink((await params).token))
  return <NextIntlClientProvider locale={await getLocale()} messages={{ calendar, common: { team: common.team }, footer, linkRequest, missionBrief, myAnswers, myPage, myWorkload, orgUnavailable, push, registrationState, replies, replacementPool, rhythm, series, shiftInfo, shiftRoster, shiftSwaps, signupErrors: { answer: signupErrors.answer }, signupFields, teamNotes, waitlistSteps, withdrawal, workload }}>{children}</NextIntlClientProvider>
}
