// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import { NextIntlClientProvider } from "next-intl"
import { createTranslator } from "use-intl/core"
import type { AppLocale } from "./locales"
import { messagesFor } from "./messages"

/** next-intl/server in French for a server page's test: `vi.mock("next-intl/server", async () => (await import("@/i18n/testing")).frenchServer)`. */
export const frenchServer = {
  getLocale: async () => "fr",
  getMessages: async () => messagesFor("fr"),
  getTranslations: async (namespace: string) => createTranslator({ locale: "fr", messages: messagesFor("fr"), namespace: namespace as "waitlistOffer.page" }),
}

/** A component's texts, for its test: `render(<Page />, { wrapper: textsIn("fr") })`. */
export const textsIn = (locale: AppLocale) => function Texts({ children }: { children: ReactNode }) {
  return <NextIntlClientProvider locale={locale} messages={messagesFor(locale)} timeZone="Europe/Zurich">{children}</NextIntlClientProvider>
}
