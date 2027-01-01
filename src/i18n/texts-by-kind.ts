// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import type { EventKind } from "@/lib/event-kind"
import { withChanges, type Changes } from "./changes"
import { DEFAULT_LOCALE } from "./locales"
import type { Messages } from "./messages"

/**
 * One view as the server itself writes it, in the words of the event's kind (#2049), in French until
 * a request carries its language (#1981). For a module that must stay light: it loads its own view
 * only, where `frenchAnswers` loads the whole catalogue.
 */
export function textsByKind<V extends keyof Messages & string>(view: V, usual: Messages[V], activity: Changes<Messages[V]>): (kind: EventKind) => ReturnType<typeof useTranslations<V>> {
  const of = (texts: object) => createTranslator({ locale: DEFAULT_LOCALE, messages: { [view]: texts }, namespace: view } as never) as unknown as ReturnType<typeof useTranslations<V>>
  const said = { benevolat: of(usual as object), activite: of(withChanges(usual as object, activity as Changes<object>)) }
  return (kind) => said[kind]
}
