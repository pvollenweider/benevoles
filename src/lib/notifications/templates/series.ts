// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { escapeHtml } from "@/lib/html-escape"
import { seriesDay, seriesUntil, type SeriesPattern } from "../../registration-series-copy"
import { btn, myPageUrl, wrap, type RenderedEmail } from "./shared"
import { emailTexts, type Said } from "./texts"
import { elidesBefore } from "../../french-elision"
import { digestMonthName, type DigestLine, type DigestSection, type DigestState } from "../../series-digest"

type Say = ReturnType<typeof emailTexts>["say"]

const REASONS = ["full", "overlap", "role_limit", "workload", "minimum_age", "reserved", "assigned_only"] as const

/** One date of the recap: « place confirmée », « pas de place : complet ». The page gives the same reasons. */
function recapState(d: { outcome: string; reason: string | null }, say: Say): Said {
  if (d.outcome === "refused") return say("seriesEmails.state.refused", { reason: say(`series.reason.${REASONS.find((r) => r === d.reason) ?? "other"}`) })
  return say(`seriesEmails.state.${d.outcome === "waiting" || d.outcome === "requested" ? d.outcome : "registered"}`)
}

/**
 * Recap of one scheduled pass of a series (#1921): the dates it added or could not add, oldest
 * first, and the personal page. Never for the creation pass, which the page reports itself.
 */
type RecapDate = { day: string; outcome: string; reason: string | null }

export function renderSeriesRecap(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string; eventTitle: string; pattern: SeriesPattern; roleName: string; startTime: string; endTime: string
    dates: RecapDate[]; orgSlug?: string; editToken?: string | null
    /** #1933; absent in a payload queued before it. */
    reminder?: "none" | "eve" | "monthly"
    /** « La veille » chosen but this event sends none (#1933). */
    eveUnavailable?: boolean
    /** The series' first recap: say where to put the dates in a calendar. */
    calendarHint?: boolean
  }
  const { locale, say, own, rhythm, seriesTitle } = emailTexts(p)
  const hello = say("emails.bonjour", { firstName: String(d.volunteerName ?? "").split(" ")[0] })
  const dates = [...d.dates].sort((a, b) => a.day.localeCompare(b.day))
  const values = {
    title: seriesTitle(d.pattern, d.roleName), hours: `${clockTime(d.startTime)}–${clockTime(d.endTime)}`,
    eventTitle: own(d.eventTitle), count: dates.length,
  }
  const url = d.editToken ? myPageUrl(d.orgSlug, d.editToken) : null
  const lead = say("seriesEmails.recap.lead", values)
  const lines = dates.map((x) => say("seriesEmails.line", { day: seriesDay(x.day), state: recapState(x, say) }))
  const stop = say("seriesEmails.recap.stop", { stop: say("series.stop", { rhythm: rhythm(d.pattern) }) })
  const reminder = d.reminder ? say(`seriesEmails.reminder.${d.reminder === "eve" && d.eveUnavailable === true ? "eveUnavailable" : d.reminder}`) : null
  const calendar = d.calendarHint && url ? say("seriesEmails.recap.calendar") : null

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    ...lines.map((x) => `- ${x.text}`),
    ``,
    ...(url ? [say("seriesEmails.seeDatesLink").text, url, ``] : []),
    ...(calendar ? [calendar.text, ``] : []),
    ...(reminder ? [reminder.text, ``] : []),
    stop.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p style="color:#555">${lead.html}</p>
    <ul style="color:#333;padding-left:1.25em">
      ${lines.map((x) => `<li style="margin:0.4em 0">${x.html}</li>`).join("")}
    </ul>
    ${url ? `<p style="margin-top:1.25em">${btn(url, say("seriesEmails.seeDates").html)}</p>` : ""}
    ${calendar ? `<p style="color:#555;margin-top:1.25em">${calendar.html}</p>` : ""}
    ${reminder ? `<p style="color:#555;margin-top:1.25em">${reminder.html}</p>` : ""}
    <p style="color:#555;margin-top:1.25em">${stop.html}</p>
  `, say("seriesEmails.recap.preheader", values).text, locale)

  return { subject: say("seriesEmails.recap.subject", values).text, html, text }
}

/** Where the email's button lands: the personal page, the series panel of that registration open. */
export function seriesConfirmUrl(orgSlug: string | undefined, editToken: string, registrationId: string): string {
  return `${myPageUrl(orgSlug, editToken)}?serie=${encodeURIComponent(registrationId)}`
}

// An email may be read long after it is sent: its end day always carries the year.
const EPOCH = new Date(0)

type ConfirmItem = {
  registrationId: string; editToken: string; pattern: SeriesPattern
  roleName: string; startTime: string; endTime: string; until: string
}

/**
 * « Venir chaque mardi » ticked on the form without proof of the address (#1921): nothing is
 * stored; this asks the owner of the address to confirm from their page. One button per ticked
 * slot, its text unique (the slot in it), the address under it for clients that drop the styling.
 */
export function renderSeriesConfirm(p: NotificationPayload): RenderedEmail {
  const d = p.data as { volunteerName: string; eventTitle: string; orgSlug?: string; items: ConfirmItem[] }
  const { locale, say, own, rhythm } = emailTexts(p)
  const hello = say("emails.bonjour", { firstName: String(d.volunteerName ?? "").split(" ")[0] })
  const items = d.items ?? []
  const several = items.length > 1
  const only = items.length === 1 ? { eventTitle: own(d.eventTitle), rhythm: rhythm(items[0].pattern) } : null
  const event = { eventTitle: own(d.eventTitle) }
  const lead = only ? say("seriesEmails.confirm.lead", only) : say("seriesEmails.confirm.leadSeveral", event)
  const subject = only ? say("seriesEmails.confirm.subject", only) : say("seriesEmails.confirm.subjectSeveral", event)
  const slots = items.map((x) => {
    const said = rhythm(x.pattern)
    const role = own(x.roleName)
    return {
      url: seriesConfirmUrl(d.orgSlug, x.editToken, x.registrationId),
      slot: say("seriesEmails.confirm.slot", { rhythm: `${said[0].toUpperCase()}${said.slice(1)}`, start: x.startTime, end: x.endTime, role, day: seriesUntil(x.until, EPOCH) }),
      button: say(several ? "seriesEmails.confirm.buttonSlot" : "seriesEmails.confirm.button", several ? { rhythm: said, role, hours: `${x.startTime}–${x.endTime}` } : { rhythm: said }),
    }
  })
  const note = say(several ? "seriesEmails.confirm.noteSeveral" : "seriesEmails.confirm.note")
  const ignore = say("seriesEmails.confirm.ignore")

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    ...slots.flatMap((x) => [
      x.slot.text,
      say("seriesEmails.confirm.buttonLink", { button: x.button }).text,
      x.url,
      ``,
    ]),
    note.text,
    ``,
    ignore.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p style="color:#333">${lead.html}</p>
    ${slots.map(({ url, slot, button }) => `<div style="margin:1.25em 0">
      <p style="color:#333;margin:0 0 0.75em">${slot.html}</p>
      <p style="margin:0">${btn(url, button.html)}</p>
      <p style="color:#555;font-size:12px;margin:0.5em 0 0;word-break:break-all"><a href="${escapeHtml(url)}" style="color:#1d4ed8;text-decoration:underline">${escapeHtml(url)}</a></p>
    </div>`).join("")}
    <p style="color:#555">${note.html}</p>
    <p style="color:#555">${ignore.html}</p>
  `, say("seriesEmails.confirm.preheader", { lead }).text, locale)

  return { subject: subject.text, html, text }
}

/** The digest's states, in the words of the recap. */
const DIGEST_STATE = { place: "registered", waiting: "waiting", request: "requested", expected: "expected" } as const satisfies Record<DigestState, string>

/**
 * The monthly digest of a person's series for one event (#1933): « Tes créneaux de janvier ».
 * One block per series, its dates in order: held ones with their state, then the ones still to
 * open, which are said to be added later, never presented as places.
 */
export function renderSeriesDigest(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string; eventTitle: string; month: string; sections: DigestSection[]; orgSlug?: string; editToken?: string | null
  }
  const { locale, say, own, seriesTitle } = emailTexts(p)
  const hello = say("emails.bonjour", { firstName: String(d.volunteerName ?? "").split(" ")[0] })
  const sections = d.sections ?? []
  const month = digestMonthName(d.month)
  const values = { month, elides: elidesBefore(month) ? "yes" : "no", eventTitle: own(d.eventTitle), count: sections.reduce((n, s) => n + s.lines.length, 0) }
  const url = d.editToken ? myPageUrl(d.orgSlug, d.editToken) : null
  const lead = say("seriesEmails.digest.lead", values)
  const line = (l: DigestLine) => {
    const said = { day: seriesDay(l.day), state: say(`seriesEmails.state.${DIGEST_STATE[l.state]}`) }
    return l.hours ? say("seriesEmails.lineHours", { ...said, hours: l.hours }) : say("seriesEmails.line", said)
  }
  // A digest queued before its sections carried the series has the French title only.
  const titleOf = (s: DigestSection) => (s.series ? seriesTitle(s.series.pattern, s.series.roleName) : own(s.title))
  const after = say("seriesEmails.digest.after")

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    ...sections.flatMap((s) => [say("seriesEmails.digest.sectionText", { title: titleOf(s), hours: s.hours }).text, ...s.lines.map((l) => `- ${line(l).text}`), ``]),
    ...(url ? [say("seriesEmails.seeDatesLink").text, url, ``] : []),
    after.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p style="color:#333">${lead.html}</p>
    ${sections.map((s) => `
    <h3 style="font-size:1em;font-weight:400;color:#333;margin:1.25em 0 0.25em">${say("seriesEmails.digest.section", { title: titleOf(s), hours: s.hours }).html}</h3>
    <ul style="color:#333;padding-left:1.25em;margin-top:0.25em">
      ${s.lines.map((l) => `<li style="margin:0.4em 0">${line(l).html}</li>`).join("")}
    </ul>`).join("")}
    ${url ? `<p style="margin-top:1.25em">${btn(url, say("seriesEmails.seeDates").html)}</p>` : ""}
    <p style="color:#555;margin-top:1.25em">${after.html}</p>
  `, lead.text, locale)

  return { subject: say("seriesEmails.digest.subject", values).text, html, text }
}
