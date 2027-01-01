// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import type { EventKind } from "@/lib/event-kind"
import { withChanges, type Changes } from "./changes"
import { currentLocale } from "./current"
import { ENGLISH, PSEUDO_LOCALE, type AppLocale } from "./locales"
import type { Messages } from "./messages"
import { pseudoMessages } from "./pseudo"

/**
 * Texts that follow the language (#1981): `make` gives those of one language, and each sentence is
 * written in the current one (src/i18n/current.ts). So a module keeps them in a constant, and a
 * request or an email in English reads them in English.
 */
export function inCurrentLanguage<T extends object>(make: (locale: AppLocale) => T): T {
  const made = new Map<AppLocale, T>()
  const now = () => {
    const locale = currentLocale()
    let texts = made.get(locale)
    if (!texts) made.set(locale, (texts = make(locale)))
    return texts as unknown as ((...values: unknown[]) => unknown) & Record<string, (...values: unknown[]) => unknown>
  }
  const say = (...values: unknown[]) => now()(...values)
  return Object.assign(say, Object.fromEntries(["rich", "markup", "raw", "has"].map((way) => [way, (...values: unknown[]) => now()[way](...values)]))) as unknown as T
}

/** One view, in its own file for each language: for a module that must not load the whole catalogue. */
type OneView<V extends keyof Messages> = { fr: Messages[V]; en: Messages[V] }
type OneViewActivity<V extends keyof Messages> = { fr: Changes<Messages[V]>; en: Changes<Messages[V]> }

const inLocale = <T>(texts: { fr: T; en: T }, locale: AppLocale): T => (locale === ENGLISH ? texts.en : texts.fr)

/** `viewTexts("workload", { fr, en })`: the sentences of one view, in the current language. */
export const viewTexts = <V extends keyof Messages & string>(view: V, texts: OneView<V>): ReturnType<typeof useTranslations<V>> =>
  inCurrentLanguage((locale) => translator(view, inLocale(texts, locale), locale))

/** The same in the words of an event's kind (#2049). */
export function viewTextsByKind<V extends keyof Messages & string>(view: V, usual: OneView<V>, activity: OneViewActivity<V>): (kind: EventKind) => ReturnType<typeof useTranslations<V>> {
  const said = {
    benevolat: viewTexts(view, usual),
    activite: inCurrentLanguage((locale) => translator(view, withChanges(inLocale(usual, locale) as object, inLocale(activity, locale) as Changes<object>) as Messages[V], locale)),
  }
  return (kind) => said[kind]
}

function translator<V extends keyof Messages & string>(view: V, texts: Messages[V], locale: AppLocale): ReturnType<typeof useTranslations<V>> {
  const messages = { [view]: locale === PSEUDO_LOCALE ? pseudoMessages(texts) : texts }
  return createTranslator({ locale, messages, namespace: view } as never) as unknown as ReturnType<typeof useTranslations<V>>
}
