// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import type { EventKind } from "@/lib/event-kind"
import { DEFAULT_LOCALE } from "./locales"
import { messagesFor, type Messages } from "./messages"
import { inCurrentLanguage } from "./spoken-texts"

/**
 * What a route answers, in the language of the request: `const say = serverTexts("eventAnswers")`.
 * On the server only: it holds the whole catalogue.
 * `kind`: the event's, for a view with its own words for an « Activité » (messages/fr/activity/).
 */
export const serverTexts = <N extends keyof Messages>(view: N, kind?: EventKind) =>
  inCurrentLanguage((locale) => createTranslator({ locale, messages: messagesFor(locale, kind), namespace: view }) as unknown as ReturnType<typeof useTranslations<N>>)

/** The same, always in French: what is written for the operator, or kept in the database as a sentence. */
export const frenchTexts = <N extends keyof Messages>(view: N, kind?: EventKind) =>
  createTranslator({ locale: DEFAULT_LOCALE, messages: messagesFor(DEFAULT_LOCALE, kind), namespace: view }) as unknown as ReturnType<typeof useTranslations<N>>
