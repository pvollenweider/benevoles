// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages } from "next-intl/server"
import { VOLUNTEER_MANIFEST_PATH } from "@/lib/volunteer-manifest"

// The page is a client component: its title comes from here, the name the emails' buttons and the
// guides give it (#1099). A personal page is never indexed. The web app manifest (#593) is linked
// from this page only: it is the one page of the site meant to be installed, and its manifest has
// no start address, so the installed app opens the page it was installed from (see
// src/lib/volunteer-manifest.ts). The Home Screen name on iPhone comes from appleWebApp.title.
export const metadata: Metadata = {
  title: "Mes inscriptions",
  robots: { index: false },
  manifest: VOLUNTEER_MANIFEST_PATH,
  appleWebApp: { title: "Mes inscriptions" },
}

/** Not converted yet: only the texts of a link that does not work, of the fields shared with the sign-up form, of the calendar card, of « Avant ta mission » and the practical info, of « Mes réponses », of « Pauses et charge », of « Dépanner l'équipe », of « Les mots de l'équipe », of « Qui est inscrit », of « Échanger un créneau », of the personal links, « Mes disponibilités », « Mes limites » and the tasks, of a withdrawal and of the series of dates (#648). */
export default async function MyRegistrationsLayout({ children }: { children: React.ReactNode }) {
  const { calendar, linkRequest, missionBrief, myAnswers, myPage, myWorkload, replacementPool, series, shiftInfo, shiftRoster, shiftSwaps, signupErrors, signupFields, teamNotes, withdrawal } = await getMessages()
  return <NextIntlClientProvider locale={await getLocale()} messages={{ calendar, linkRequest, missionBrief, myAnswers, myPage, myWorkload, replacementPool, series, shiftInfo, shiftRoster, shiftSwaps, signupErrors: { answer: signupErrors.answer }, signupFields, teamNotes, withdrawal }}>{children}</NextIntlClientProvider>
}
