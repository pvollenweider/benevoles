// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The one place that writes a day or an hour for people (#1981), so that a second language changes
 * them all at once. src/lib/__tests__/dates.test.ts refuses a French date written anywhere else.
 */

/** The time zone is never left out: without it, a day depends on the server or on the visitor's computer. */
export type DateTextOptions = Intl.DateTimeFormatOptions & { timeZone: string | undefined }

/** The regional language whose dates and amounts are written: day first, 24 hours. Another language is its own, « de » or « it ». */
export function dateLanguage(locale: string): string {
  const language = locale.split("-")[0]
  return language === "fr" ? "fr-FR" : language === "en" ? "en-GB" : locale
}

const formats = new Map<string, Intl.DateTimeFormat>()

/** Creating a format is slow, and lists write hundreds of dates with the same one. */
function formatFor(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const tag = dateLanguage(locale)
  const key = `${tag} ${JSON.stringify(options)}`
  let format = formats.get(key)
  if (!format) formats.set(key, (format = new Intl.DateTimeFormat(tag, options)))
  return format
}

/**
 * « lundi 1er juin », « 5 juil. à 14:30 », « 01/06/2026 »: `options` says which parts to write and in
 * which time zone. French writes the first day of a month « 1er » when the month is in letters;
 * English never puts a comma after the day of the week, which Intl does only when the year follows.
 */
export function dateText(date: Date, locale: string, options: DateTextOptions): string {
  // As toLocaleDateString does: a wrong date must not stop an email or a page.
  if (Number.isNaN(date.getTime())) return "Invalid Date"
  const parts = formatFor(locale, options).formatToParts(date)
  const first = locale.split("-")[0] === "fr" && parts.some((p) => p.type === "month" && /\p{L}/u.test(p.value))
  const english = locale.split("-")[0] === "en"
  return parts.map((p, i) => {
    if (first && p.type === "day" && p.value === "1") return "1er"
    return english && p.value === ", " && parts[i - 1]?.type === "weekday" ? " " : p.value
  }).join("")
}

/** The day of the month alone, at the start of « 1er au 3 juin ». */
export function dayOfMonthText(date: Date, locale: string, timeZone: string): string {
  const day = formatFor(locale, { timeZone, day: "numeric" }).format(date)
  return locale.split("-")[0] === "fr" && day === "1" ? "1er" : day
}
