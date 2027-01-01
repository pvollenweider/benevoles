// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { AsyncLocalStorage } from "node:async_hooks"
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external"
import { LANGUAGE_READER } from "./current"
import { LANGUAGE_HEADER, type AppLocale } from "./locales"

const holder = globalThis as { [LANGUAGE_READER]?: () => string | null | undefined; __languageScope?: AsyncLocalStorage<AppLocale> }

/** One storage per process, whichever bundle loads this module first. */
const scope = (holder.__languageScope ??= new AsyncLocalStorage<AppLocale>())

/**
 * The language of the request, as the proxy wrote it in its headers. Next.js keeps them next to each
 * request it answers, page or route; `headers()` gives the same ones, but only as a promise, which
 * the modules that write a sentence cannot wait for. Outside of a request, nothing.
 */
function ofRequest(): string | null {
  const store = workUnitAsyncStorage.getStore()
  return store?.type === "request" ? store.headers.get(LANGUAGE_HEADER) : null
}

holder[LANGUAGE_READER] = () => scope.getStore() ?? ofRequest()

/** Runs `write` in this language, whatever the request's: an email to a volunteer, sent by an organiser. */
export const inLanguage = <T>(locale: AppLocale, write: () => T): T => scope.run(locale, write)
