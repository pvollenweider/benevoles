// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { LOCALE_COOKIE, browserLanguages, pickLocale } from "./locales"

/** Each language in its own name, so that whoever reads it finds it from any page. */
export const LANGUAGE_NAMES: Readonly<Record<string, string>> = { en: "English", fr: "Français" }

/** « The browser's language », kept in place of a language. */
export const AUTOMATIC = "auto"

const YEAR_IN_SECONDS = 365 * 24 * 60 * 60

/** Remembers the language chosen on this browser, for a year. Nothing else is kept. */
export function keepLanguage(language: string): void {
  document.cookie = `${LOCALE_COOKIE}=${language}; path=/; max-age=${YEAR_IN_SECONDS}; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`
}

/**
 * Whether to offer the choice at the top of a page: several languages, none of them the browser's,
 * and nothing chosen yet. A browser that says nothing is left alone.
 */
export function offersLanguageLine(offered: readonly string[], chosen: string | null | undefined, acceptLanguage: string | null): boolean {
  return offered.length > 1 && !chosen && browserLanguages(acceptLanguage).length > 0 && pickLocale({ acceptLanguage }, offered) === null
}
