// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { cookies, headers } from "next/headers"
import { getRequestConfig } from "next-intl/server"
import { DEFAULT_LOCALE, LOCALE_COOKIE, TRANSLATED_PAGE_HEADER, resolveLocale } from "./locales"
import { messagesFor } from "./messages"

/** The language and texts of a request: French everywhere but on the pages already converted. */
export default getRequestConfig(async () => {
  const h = await headers()
  const locale = h.has(TRANSLATED_PAGE_HEADER)
    ? resolveLocale({ chosen: (await cookies()).get(LOCALE_COOKIE)?.value, acceptLanguage: h.get("accept-language") })
    : DEFAULT_LOCALE
  return { locale, messages: messagesFor(locale), timeZone: "Europe/Zurich" }
})
