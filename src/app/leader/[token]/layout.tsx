// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextIntlClientProvider } from "next-intl"
import { getLocale } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"
import { kindOfLeaderLink } from "@/lib/event-kind-server"

/** Only the texts the page reads, for the kind of its event (#2049). */
export default async function SectorLeaderLayout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  const { leaderPage, staffingState, footer, orgUnavailable } = await eventMessages(await kindOfLeaderLink((await params).token))
  return <NextIntlClientProvider locale={await getLocale()} messages={{ leaderPage, staffingState, footer, orgUnavailable }}>{children}</NextIntlClientProvider>
}
