// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { tokenPath } from "@/lib/token-path"
import { LOCALE_COOKIE, PAGE_LANGUAGE_HEADER } from "./locales"

/** Each language in its own name, so that whoever reads it finds it from any page. */
export const LANGUAGE_NAMES: Readonly<Record<string, string>> = { en: "English", fr: "Français" }

/** « The browser's language », kept in place of a language. */
export const AUTOMATIC = "auto"

const YEAR_IN_SECONDS = 365 * 24 * 60 * 60

/** Remembers the language chosen on this browser, for a year. Nothing else is kept. */
export function keepLanguage(language: string): void {
  document.cookie = `${LOCALE_COOKIE}=${language}; path=/; max-age=${YEAR_IN_SECONDS}; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`
}

/** Goes back to the browser's language. */
export function forgetLanguage(): void {
  document.cookie = `${LOCALE_COOKIE}=; path=/; max-age=0; samesite=lax`
}

/** Sent with a form whose address names no event, so that its answer and its emails are in the page's language. */
export const pageLanguageHeader = () => ({ [PAGE_LANGUAGE_HEADER]: document.documentElement.lang })

/** Where a personal page keeps the language of its person's emails; null on any other page. */
export function personalLanguageRoute(pathname: string): string | null {
  const [, page, token] = /^\/(my|mes-inscriptions)\/([^/]+)/.exec(pathname) ?? []
  return tokenPath(page === "my" ? "/api/public/registrations" : "/api/public/mes-inscriptions", token, "/language")
}

/**
 * A language chosen from the link of a page: kept on this browser, and on a personal page for the
 * person's emails too. The page changes language whether or not that last part went through.
 */
export function chooseLanguage(language: string): void {
  keepLanguage(language)
  const route = personalLanguageRoute(window.location.pathname)
  if (!route) return
  fetch(route, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language }), keepalive: true }).catch(() => {
    // Offline: the emails keep their language until the next choice.
  })
}
