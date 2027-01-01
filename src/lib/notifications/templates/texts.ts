// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE, frenchLang, isLocale } from "@/i18n/locales"
import { messagesFor, type Messages } from "@/i18n/messages"
import { eventKindOf } from "@/lib/event-kind"
import { dayInSentence, shiftHours } from "@/i18n/format"
import { clockTime, crossesMidnight } from "@/lib/gantt-utils"
import { spokenShiftName } from "@/lib/spoken-time"
import type { SeriesPattern } from "@/lib/registration-series-copy"
import { rhythmIn } from "@/lib/rhythm-texts"
import type { NotificationPayload } from "../types"
import { escapeHtml, orgPersonalPageUrl } from "./shared"

/** The same words for the two versions of an email. `html` is ready to insert, already escaped. */
export type Said = { text: string; html: string }

type Leaf<T> = { [K in keyof T & string]: T[K] extends string ? K : `${K}.${Leaf<T[K]>}` }[keyof T & string]
export type MessageKey = Leaf<Messages>

type SpokenShift = { roleName: string; label?: string | null; date: string; startTime: string; endTime: string }

/**
 * The catalogue for one email (#648), in the recipient's language. One message serves both versions:
 * its <strong> only shows in the HTML, its <quoted> is quotes in the text and bold in the HTML, its <named> « » in the text and bold in the HTML. A
 * other tag (a link) goes in `tags`, for the HTML only. A plain string given as a value is escaped in the HTML; the message's own tags are the only markup.
 */
export function emailTexts(p: Pick<NotificationPayload, "locale" | "eventKind">) {
  const locale = isLocale(p.locale) ? p.locale : DEFAULT_LOCALE
  const messages = messagesFor(locale, eventKindOf(p.eventKind))
  // Typed by MessageKey here: the values of a key chosen at run time cannot be.
  const t = createTranslator({ locale, messages }) as unknown as { markup(key: string, values: Record<string, unknown>): string }
  const lang = frenchLang(locale)

  const say = (key: MessageKey, values: Record<string, string | number | Said> = {}, tags: Record<string, (chunks: string) => string> = {}): Said => {
    const of = (version: "text" | "html") => Object.fromEntries(Object.entries(values).map(([name, v]) =>
      [name, typeof v === "object" ? v[version] : typeof v === "string" && version === "html" ? escapeHtml(v) : v]))
    const plain = Object.fromEntries(Object.keys(tags).map((name) => [name, (chunks: string) => chunks]))
    const bold = (chunks: string) => `<strong>${chunks}</strong>`
    return {
      text: t.markup(key, { ...plain, ...of("text"), strong: (chunks: string) => chunks, quoted: (chunks: string) => `"${chunks}"`, named: (chunks: string) => t.markup("emails.named", { name: `${chunks}` }) }),
      html: t.markup(key, { ...tags, ...of("html"), strong: bold, quoted: bold, named: bold }),
    }
  }
  /** What the association wrote (an event, a shift), marked as French in an email in another language. */
  const own = (text: string): Said => ({ text, html: lang ? `<span lang="${lang}">${escapeHtml(text)}</span>` : escapeHtml(text) })

  const rhythm = rhythmIn((key, values) => say(`rhythm.${key}`, values).text, locale)

  return {
    locale,
    /** One view of the catalogue: `at("reset.title")` for `say("accountEmails.reset.title")`. */
    of: <V extends keyof Messages & string>(view: V) =>
      (key: Leaf<Messages[V]>, values?: Parameters<typeof say>[1], tags?: Parameters<typeof say>[2]) => say(`${view}.${key}` as MessageKey, values, tags),
    /** « chaque mardi », « le 1er samedi du mois ». */
    rhythm,
    /** « Chaque mardi · Accueil ». */
    seriesTitle: (pattern: SeriesPattern, roleName: string): Said => {
      const said = rhythm(pattern)
      return say("series.title", { rhythm: `${said.charAt(0).toUpperCase()}${said.slice(1)}`, role: own(roleName) })
    },
    shiftInfo: messages.shiftInfo,
    say,
    own,
    /** The association's own name, or « l'équipe » (see `teamNameOf` for where a sentence may use it). */
    team: (organizationName: string | null | undefined): Said => {
      const name = organizationName?.trim()
      return name ? { text: name, html: escapeHtml(name) } : say("common.team")
    },
    /** « 22:00–02:00 (jusqu'au lendemain) ». */
    range: (start: string, end: string): Said => {
      const range = `${clockTime(start)}–${clockTime(end)}`
      return crossesMidnight(start, end) ? say("emails.rangeNextDay", { range }) : { text: range, html: escapeHtml(range) }
    },
    /** « de 22:00 à 02:00 le lendemain ». */
    hours: ({ startTime, endTime }: { startTime: string; endTime: string }): Said =>
      say(crossesMidnight(startTime, endTime) ? "emails.hoursNextDay" : "common.timeRange", { start: clockTime(startTime), end: clockTime(endTime) }),
    /** « Bar, Soir, samedi 4 juillet, de 10h à 12h ». */
    shift: (s: SpokenShift): Said => {
      const { nextDay, ...hours } = shiftHours(s.startTime, s.endTime)
      return say("emails.shift", { name: own(spokenShiftName(s)), day: dayInSentence(s.date), hours: say(nextDay ? "common.timeRangeNextDay" : "common.timeRange", hours) })
    },
    /** The organisation-wide link when the payload has one (#1429, lot B), with the sentence shown under its button. */
    orgLink: (d: { orgToken?: string | null; orgSlug?: string; organizationName?: string | null }) => {
      if (!d.orgToken || !d.organizationName) return null
      const scope = say("emails.orgScope", { organizationName: d.organizationName })
      return { url: orgPersonalPageUrl(d.orgSlug, d.orgToken), scope: scope.text, scopeHtml: `<p style="color:#666;font-size:0.85em;margin-top:0.5em">${scope.html}</p>` }
    },
  }
}
