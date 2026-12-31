// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getTranslations } from "next-intl/server"
import { eventMessages } from "@/i18n/event-messages"
import { kindOfHandoverLink } from "@/lib/event-kind-server"

// The page of a handover link (#1923) is a client component: its default title comes from here,
// the page sets its own per state. A personal link is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("handover.titles"))("loading"), robots: { index: false } }
}

/** Only the texts the page reads, for the kind of its event (#2049). */
export default async function HandoverLayout({ children, params }: { children: React.ReactNode; params: Promise<{ token: string }> }) {
  const { common, footer, handover, signupErrors, signupFields } = await eventMessages(await kindOfHandoverLink((await params).token))
  return <NextIntlClientProvider locale={await getLocale()} messages={{ common, footer, handover, signupErrors: { answer: signupErrors.answer }, signupFields }}>{children}</NextIntlClientProvider>
}
