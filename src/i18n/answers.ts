// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import type { EventKind } from "@/lib/event-kind"
import { DEFAULT_LOCALE } from "./locales"
import { messagesFor, type Messages } from "./messages"

/**
 * What a route answers, in French until a request carries its language (#1981):
 * `const say = frenchAnswers("eventAnswers")`. On the server only: it holds the whole catalogue.
 * `kind`: the event's, for a view with its own words for an « Activité » (activity.json).
 */
export const frenchAnswers = <N extends keyof Messages>(view: N, kind?: EventKind) =>
  createTranslator({ locale: DEFAULT_LOCALE, messages: messagesFor(DEFAULT_LOCALE, kind), namespace: view }) as unknown as ReturnType<typeof useTranslations<N>>
