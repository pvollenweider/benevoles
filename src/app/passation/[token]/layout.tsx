// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages } from "next-intl/server"

// The page of a handover link (#1923) is a client component: its default title comes from here,
// the page sets its own per state. A personal link is never indexed.
export const metadata: Metadata = {
  title: "Proposition de reprise",
  robots: { index: false },
}

/** Not converted yet: only the texts of the fields shared with the sign-up form (#648). */
export default async function HandoverLayout({ children }: { children: React.ReactNode }) {
  const { signupFields } = await getMessages()
  return <NextIntlClientProvider locale={await getLocale()} messages={{ signupFields }}>{children}</NextIntlClientProvider>
}
