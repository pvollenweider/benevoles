// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import { NextIntlClientProvider, type useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import type { AppLocale } from "./locales"
import { messagesFor, type Messages } from "./messages"

/** next-intl/server in French for a server page's test: `vi.mock("next-intl/server", async () => (await import("@/i18n/testing")).frenchServer)`. */
export const frenchServer = {
  getLocale: async () => "fr",
  getMessages: async () => messagesFor("fr"),
  getTranslations: async (namespace: string) => createTranslator({ locale: "fr", messages: messagesFor("fr"), namespace: namespace as "waitlistOffer.page" }),
}

/** One area's texts, for a function that takes them: `barText(input, textsOf("eventSchedule"))`. */
export const textsOf = <N extends keyof Messages>(namespace: N, locale: AppLocale = "fr") =>
  createTranslator({ locale, messages: messagesFor(locale), namespace }) as unknown as ReturnType<typeof useTranslations<N>>

/** A component's texts, for its test: `render(<Page />, { wrapper: textsIn("fr") })`. */
export const textsIn = (locale: AppLocale) => function Texts({ children }: { children: ReactNode }) {
  return <NextIntlClientProvider locale={locale} messages={messagesFor(locale)} timeZone="Europe/Zurich">{children}</NextIntlClientProvider>
}

/** An element with the French catalogue around it, for a render without Testing Library (server, hydration). */
export const inFrench = (ui: ReactNode) => {
  const Texts = textsIn("fr")
  return <Texts>{ui}</Texts>
}

/**
 * The texts of an email that did not come from the catalogue, in the pseudo-language: subject, text
 * version, and every text of the HTML (preheader included). `known` lists what people wrote, the
 * dates and the links.
 */
export function emailTextsOutside(email: { subject: string; html: string; text: string }, known: readonly string[]): string[] {
  const body = new DOMParser().parseFromString(email.html, "text/html").body
  return [email.subject, email.text, body.textContent ?? ""].flatMap((version) => {
    let depth = 0
    const outside = [...known.reduce((rest, k) => rest.replaceAll(k, ""), version)].filter((c) => {
      if (c === "[") depth++
      else if (c === "]") depth--
      else return depth === 0
      return false
    }).join("")
    return [...outside.split("\n").map((line) => line.trim()).filter((line) => /\p{L}/u.test(line)), ...(depth === 0 ? [] : ["unbalanced brackets"])]
  })
}
