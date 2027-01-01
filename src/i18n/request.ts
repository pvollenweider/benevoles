// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { headers } from "next/headers"
import { getRequestConfig } from "next-intl/server"
import { kindOfAdminPage } from "@/lib/admin-event-kind"
import { REQUEST_PATH_HEADER } from "@/lib/admin-next"
import { DEFAULT_LOCALE, LANGUAGE_HEADER, isLocale } from "./locales"
import { messagesFor } from "./messages"

/** The language and texts of a request, in the language the proxy found for it (src/proxy.ts).
 * An organiser page of an « Activité » gets its words here (#2049), from the event in its address. */
export default getRequestConfig(async () => {
  const h = await headers()
  const found = h.get(LANGUAGE_HEADER)
  const locale = isLocale(found) ? found : DEFAULT_LOCALE
  return { locale, messages: messagesFor(locale, await kindOfAdminPage(h.get(REQUEST_PATH_HEADER))), timeZone: "Europe/Zurich" }
})
