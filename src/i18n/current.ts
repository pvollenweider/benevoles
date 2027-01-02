// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE, isLocale, languageOf, type AppLocale, type InEachLanguage } from "./locales"

/** Where the server leaves its reader: src/i18n/language-scope.ts sets it when the server starts. */
export const LANGUAGE_READER = Symbol.for("benevoles.language")
type Reader = () => string | null | undefined

let ofPage: AppLocale | null = null

/**
 * In the browser, told by the root layout as it renders: when the page changes language, its parts
 * are written again before `<html lang>` changes.
 */
export function pageLanguageIs(language: string): void {
  if (typeof document !== "undefined" && isLocale(language)) ofPage = language
}

/**
 * The language to write in, now (#1981). In the browser, the one of the page. On the server, the one
 * of the request being answered, or of the person an email goes to (`inLanguage`); French outside of
 * both, in a scheduled task for instance. For the modules shared by pages and routes, which write
 * dates, hours and refusals: a component or a page has `useLocale()` and `getLocale()`.
 */
export function currentLocale(): AppLocale {
  const said = typeof document === "undefined" ? (globalThis as { [LANGUAGE_READER]?: Reader })[LANGUAGE_READER]?.() : ofPage ?? document.documentElement.lang
  return isLocale(said) ? said : DEFAULT_LOCALE
}

/** The texts of one file, or a ready-made content (src/i18n/ready-made), in the language to write in. */
export const readerTexts = <T>(texts: InEachLanguage<T>, locale: string = currentLocale()): T => texts[languageOf(locale)]

/**
 * French and its pseudo-language: for a habit of French alone (« 9h30 », a space before « : »), or the
 * public site, in French or in English. Words are never chosen with it: `readerTexts` has every language.
 */
export const isFrench = (locale: string = currentLocale()): boolean => locale.split("-")[0] === DEFAULT_LOCALE

/** Whether a day or a common noun has a small letter inside a sentence: « samedi », but « Saturday ». */
const SMALL_LETTER: InEachLanguage<boolean> = { fr: true, en: false }

/** A day or a label after the start of a sentence: French writes « samedi », English keeps « Saturday ». */
export const insideSentence = (label: string, locale: string = currentLocale()): string => (readerTexts(SMALL_LETTER, locale) ? label.charAt(0).toLowerCase() + label.slice(1) : label)

/** Between a label and what it says: « Nom : valeur » in French, « Name: value » in English. */
export const colon = (): string => (isFrench() ? "\u00a0: " : ": ")

/** Between the parts of a list whose parts have commas. */
export const semicolon = (): string => (isFrench() ? "\u00a0; " : "; ")
