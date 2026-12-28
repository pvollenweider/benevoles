// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages, getTranslations } from "next-intl/server"

// The page « Mes disponibilités » (#1146) is a client component: its default title comes from here,
// the page sets the event's name once loaded. A personal link is never indexed (robots.txt too).
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("availability"))("tab"), robots: { index: false } }
}

/** Only this page's texts reach the browser. */
export default async function MyAvailabilityLayout({ children }: { children: React.ReactNode }) {
  const { availability, availabilityForm, common, footer, orgUnavailable } = await getMessages()
  return <NextIntlClientProvider locale={await getLocale()} messages={{ availability, availabilityForm, common, footer, orgUnavailable }}>{children}</NextIntlClientProvider>
}
