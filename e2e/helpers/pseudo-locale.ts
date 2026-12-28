// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Page } from "@playwright/test"
import { textsOutsideCatalogue as inPage } from "../../src/i18n/outside-catalogue"

/**
 * Shows the converted pages in the pseudo-language (src/i18n/pseudo.ts), where every catalogue text
 * is between brackets. The server must run with I18N_PSEUDO=true (playwright.config.ts).
 */
export async function showInPseudoLocale(page: Page, url: string): Promise<void> {
  await page.context().addCookies([{ name: "locale", value: "fr-x-pseudo", url }])
}

/** The texts of the page that did not come from the catalogue; `own` lists what people wrote and the dates. */
export async function textsOutsideCatalogue(page: Page, own: readonly string[]): Promise<string[]> {
  return page.evaluate(inPage, own)
}
