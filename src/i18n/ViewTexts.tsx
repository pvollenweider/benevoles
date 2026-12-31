// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import { NextIntlClientProvider } from "next-intl"
import { getLocale, getMessages } from "next-intl/server"
import type { Messages } from "./messages"

/** Texts any organiser page may show, whichever component is on it. */
export const SHARED_ORGANISER_VIEWS = ["eventActions", "organiserCommon", "requestErrors", "statusBadge"] as const satisfies readonly (keyof Messages)[]

/**
 * Gives the browser the texts of an organiser page's client components: only the views named here,
 * and the shared ones. A provider replaces the one around it, so each page names all of its own;
 * src/i18n/__tests__/organiser-views.test.ts finds a view a page forgot.
 */
export default async function ViewTexts({ views = [], children }: { views?: readonly (keyof Messages)[]; children: ReactNode }) {
  const all = (await getMessages()) as Messages
  const messages = Object.fromEntries([...SHARED_ORGANISER_VIEWS, ...views].map((view) => [view, all[view]]))
  return <NextIntlClientProvider locale={await getLocale()} messages={messages}>{children}</NextIntlClientProvider>
}
