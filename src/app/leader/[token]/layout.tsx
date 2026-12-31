// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextIntlClientProvider } from "next-intl"
import { getLocale } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"

/** Only this page's texts reach the browser. A leader is on the team's side: the usual texts, whatever the event's kind (#2049). */
export default async function SectorLeaderLayout({ children }: { children: React.ReactNode }) {
  const { leaderPage, staffingState, footer, orgUnavailable } = await eventMessages("benevolat")
  return <NextIntlClientProvider locale={await getLocale()} messages={{ leaderPage, staffingState, footer, orgUnavailable }}>{children}</NextIntlClientProvider>
}
