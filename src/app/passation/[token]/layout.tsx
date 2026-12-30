// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { NextIntlClientProvider } from "next-intl"
import { getLocale } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"
import { kindOfHandoverLink } from "@/lib/event-kind-server"

// The page of a handover link (#1923) is a client component: its default title comes from here,
// the page sets its own per state. A personal link is never indexed.
export const metadata: Metadata = {
  title: "Proposition de reprise",
  robots: { index: false },
}

/** Not converted yet: only the texts of the fields shared with the sign-up form (#648). */
export default async function HandoverLayout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  const { signupFields } = await eventMessages(await kindOfHandoverLink((await params).token))
  return <NextIntlClientProvider locale={await getLocale()} messages={{ signupFields }}>{children}</NextIntlClientProvider>
}
