// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { cookies, headers } from "next/headers"
import { getRequestConfig } from "next-intl/server"
import { kindOfAdminPage } from "@/lib/admin-event-kind"
import { REQUEST_PATH_HEADER } from "@/lib/admin-next"
import { DEFAULT_LOCALE, LOCALE_COOKIE, TRANSLATED_PAGE_HEADER, resolveLocale } from "./locales"
import { messagesFor } from "./messages"

/** The language and texts of a request: French everywhere but on the pages already converted.
 * An organiser page of an « Activité » gets its words here (#2049), from the event in its address. */
export default getRequestConfig(async () => {
  const h = await headers()
  const locale = h.has(TRANSLATED_PAGE_HEADER)
    ? resolveLocale({ chosen: (await cookies()).get(LOCALE_COOKIE)?.value, acceptLanguage: h.get("accept-language") })
    : DEFAULT_LOCALE
  return { locale, messages: messagesFor(locale, await kindOfAdminPage(h.get(REQUEST_PATH_HEADER))), timeZone: "Europe/Zurich" }
})
