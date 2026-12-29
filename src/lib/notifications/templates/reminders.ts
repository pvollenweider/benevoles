// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Reminders to registered volunteers: automatic (J-2, J-1, same day, an event's own delay) and
 * manual. Their texts are in the catalogue (messages/<language>/reminder-emails.json).
 */

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { emergencyNoteFor, shiftInfoText, withReadBeforeOnce, type ShiftInfo } from "../../shift-info"
import { myPageUrl, escapeHtml, shiftInfoHtml, btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts, type MessageKey, type Said } from "./texts"

// ── Rappels auto (#672 : un email par bénévole, événement et jour) ──────────

/** One shift of a reminder group, in time order. */
export type ReminderShift = { label: string; roleName: string; date: string; startTime: string; endTime: string } & ShiftInfo

type ReminderData = {
  volunteerName: string
  eventTitle: string
  organizationName: string
  /** Every active shift of this volunteer, event and local day still due this window (#672), sorted by start. */
  shifts: ReminderShift[]
  editToken: string
  /** Hours until the group's earliest shift (reminder_dd only). */
  hoursUntil?: number
  orgSlug?: string
  /** The event's earlier self-cancellation deadline for these shifts (#946); absent = until the start. */
  cancelNotice?: string | null
  /** That deadline has passed (#946): the button leads to whom to tell, not to « Annuler ». */
  cancelClosed?: boolean
  /** The organisation-wide link (#1429, lot B), issued when the email is queued. */
  orgToken?: string
}

/** The lines of the text version, empty ones left out: the emails about one shift are written without blanks. */
const compact = (lines: string[]) => lines.filter(Boolean)

/** What the four automatic reminders share: the shifts, then the way to say one cannot come, then the signature. */
function reminder(p: NotificationPayload, kind: "soon" | "tomorrow" | "today" | "rule") {
  const d = p.data as ReminderData
  const texts = emailTexts(p)
  const { say, own, range, orgLink, shiftInfo } = texts
  const org = orgLink(d)
  const editUrl = org?.url ?? myPageUrl(d.orgSlug, d.editToken)
  // A page attached to a poste once in the group, even when several shifts are on it (#1324).
  const shifts = withReadBeforeOnce(d.shifts)
  const single = shifts.length === 1
  const late = kind === "tomorrow" || kind === "today"

  // The lead line before the page link (#1429, lot B): with the organisation-wide link it names the
  // page the button opens; without it, only the text version has one, right above the link.
  const problem = say(
    org
      ? late ? "reminderEmails.problem.lateOnPage" : d.cancelClosed ? "reminderEmails.problem.closed" : "reminderEmails.problem.page"
      : late ? "reminderEmails.problem.lateByLink" : "reminderEmails.problem.link",
  )
  const button: MessageKey = org ? "emails.mySignups"
    : kind === "tomorrow" ? "emails.manage"
    : kind === "today" ? "reminderEmails.seeSignups"
    : d.cancelClosed ? "reminderEmails.whoToTell"
    : single ? "reminderEmails.cancel" : "reminderEmails.cancelOne"
  const bye = say(`reminderEmails.${kind}.bye`)
  // The emergency note once per email, when a shift shows the event's day-of contact (#560).
  const note = emergencyNoteFor(d.shifts) ? shiftInfo.emergency : null
  // Role and label joined like the rest of the emails: "·" between role and variant only.
  const role = (s: ReminderShift): Said => own(s.label && s.label !== s.roleName ? `${s.roleName} · ${s.label}` : s.roleName)

  return {
    ...texts, d, shifts, single, role,
    first: shifts[0],
    firstName: d.volunteerName.split(" ")[0],
    event: { eventTitle: own(d.eventTitle) },
    /** Every shift of the group, each with its practical information. */
    listText: shifts.flatMap((s) => [
      `  • ${range(s.startTime, s.endTime).text}${shiftInfo.colon}${role(s).text}`,
      ...shiftInfoText(s, shiftInfo).map((l) => `      ${l}`),
    ]),
    // A list, so that screen readers announce it and its items (#672).
    listHtml: `<ul style="list-style:none;margin:0;padding:14px 16px;background:#f9fafb;border-radius:10px">
      ${shifts.map((s) => `
    <li style="list-style:none;padding:6px 0;border-bottom:1px solid #e5e7eb">
      <strong>${range(s.startTime, s.endTime).html}</strong>
      <span style="color:#666;font-size:0.9em">${shiftInfo.colon}${role(s).html}</span>
      ${shiftInfoHtml(s, shiftInfo)}
    </li>`).join("")}
    </ul>`,
    endText: [
      ...(note ? [note] : []),
      ``,
      problem.text,
      editUrl,
      ...(org ? [org.scope] : []),
      // The self-cancellation line (#946), only when the event sets an earlier deadline.
      ...(d.cancelNotice ? [d.cancelNotice] : []),
      ``,
      bye.text,
      d.organizationName,
    ],
    endHtml: `${note ? `<p style="color:#111;font-weight:600;font-size:0.9em;border-left:4px solid #9ca3af;padding-left:8px;margin:0.75em 0 0">${escapeHtml(note)}</p>` : ""}
    ${d.cancelNotice ? `<p style="color:#555;font-size:0.9em;margin-top:1.25em">${own(d.cancelNotice).html}</p>` : ""}${org ? `<p style="color:#555;font-size:0.9em;margin-top:1.25em">${problem.html}</p>` : ""}<p style="margin-top:1.5em">${btn(editUrl, say(button).html)}</p>${org?.scopeHtml ?? ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${bye.html}<br><strong>${escapeHtml(d.organizationName)}</strong></p>
  `,
  }
}

/** The email about one shift: its day (unless it is today), its hours and its mission in one block. */
function shiftCard({ first, range, role, say, shiftInfo }: ReturnType<typeof reminder>, today = false): Said {
  const hours = today ? clockTime(first.startTime) : range(first.startTime, first.endTime)
  const { text, html } = typeof hours === "string" ? { text: hours, html: escapeHtml(hours) } : hours
  const mission = say("reminderEmails.mission", { role: role(first) })
  return {
    text: [...(today ? [] : [`📅 ${first.date}`]), `🕐 ${text}`, mission.text, ...shiftInfoText(first, shiftInfo)].join("\n"),
    html: `<div style="background:#f9fafb;border-radius:10px;padding:14px 16px;line-height:2">${today ? "" : `
      <div>📅 ${escapeHtml(first.date)}</div>`}
      <div>🕐 ${html}</div>
      <div>${mission.html}</div>
      ${shiftInfoHtml(first, shiftInfo)}
    </div>`,
  }
}

const H2 = (hello: string) => `<h2 style="margin:0 0 0.25em">${hello}</h2>`
const P = (html: string, bottom = "1.25em") => `<p style="color:#555;margin:0 0 ${bottom}">${html}</p>`

/** « Bar · 10 juillet · 10:00–12:00 »: the preheader of an email about one shift. */
const shiftSummary = ({ first, range, role }: ReturnType<typeof reminder>) => `${role(first).text} · ${first.date} · ${range(first.startTime, first.endTime).text}`

export function renderReminderJ2(p: NotificationPayload): RenderedEmail {
  const r = reminder(p, "soon")
  const { say, event, first, single } = r
  const hello = say("emails.hello", { firstName: r.firstName })
  const lead = say("reminderEmails.soon.lead", event)
  const titles = say("reminderEmails.soon.shifts", { date: first.date })
  const card = shiftCard(r)
  const intro = [hello.text, ``, lead.text, ``]

  const text = (single
    ? compact([...intro, say("reminderEmails.yourShift").text, card.text, ...r.endText])
    : [...intro, titles.text, ...r.listText, ...r.endText]).join("\n")

  const html = wrap(`
    ${H2(`${hello.html} 👋`)}
    ${P(lead.html)}
    ${single ? card.html : `${P(titles.html, "0.5em")}
    ${r.listHtml}`}${r.endHtml}`, single ? shiftSummary(r) : say("reminderEmails.preheaderMany", { count: r.shifts.length, date: first.date }).text, r.locale)

  return { subject: say("reminderEmails.soon.subject", event).text, html, text }
}

export function renderReminderJ1(p: NotificationPayload): RenderedEmail {
  const r = reminder(p, "tomorrow")
  const { say, own, event, first, single } = r
  const hello = say("emails.hello", { firstName: r.firstName })
  const place = first.locationDetails ? own(first.locationDetails) : null
  const values = { ...event, time: clockTime(first.startTime), date: first.date, role: r.role(first), count: r.shifts.length, ...(place ? { place } : {}) }
  const does = say("reminderEmails.tomorrow.role", values)

  const text = [
    hello.text,
    ``,
    ...(single
      ? [say(place ? "reminderEmails.tomorrow.textAt" : "reminderEmails.tomorrow.text", values).text, does.text, ...shiftInfoText(first, r.shiftInfo)]
      : [say("reminderEmails.tomorrow.textMany", values).text, ...r.listText]),
    ...r.endText,
  ].join("\n")

  const html = wrap(`
    ${H2(`${say("reminderEmails.tomorrow.hello", { firstName: r.firstName }).html} 🙌`)}
    ${single
      ? `${P(say(place ? "reminderEmails.tomorrow.htmlAt" : "reminderEmails.tomorrow.html", values).html)}
    <p>${does.html}</p>
    ${shiftInfoHtml(first, r.shiftInfo)}`
      : `${P(say("reminderEmails.tomorrow.htmlMany", values).html, "0.5em")}
    ${r.listHtml}`}${r.endHtml}`, say(!single ? "reminderEmails.tomorrow.preheaderMany" : place ? "reminderEmails.tomorrow.preheaderAt" : "reminderEmails.tomorrow.preheader", values).text, r.locale)

  return { subject: say("reminderEmails.tomorrow.subject", event).text, html, text }
}

export function renderReminderDd(p: NotificationPayload): RenderedEmail {
  const r = reminder(p, "today")
  const { say, own, event, first, single } = r
  const hello = say("emails.hello", { firstName: r.firstName })
  const place = first.locationDetails ? own(first.locationDetails) : null
  // 0 reads « très bientôt ».
  const values = { ...event, hours: Math.max(0, r.d.hoursUntil ?? 0), role: r.role(first), count: r.shifts.length, ...(place ? { place } : {}) }
  const card = shiftCard(r, true)

  const text = (single
    ? compact([hello.text, say("reminderEmails.today.text", values).text, card.text, ...r.endText])
    : [hello.text, ``, say("reminderEmails.today.textMany", values).text, ...r.listText, ...r.endText]).join("\n")

  const html = wrap(`
    ${H2(`${say("reminderEmails.today.hello", { firstName: r.firstName }).html} 🎉`)}
    ${single
      ? `${P(say("reminderEmails.today.html", values).html)}
    ${card.html}`
      : `${P(say("reminderEmails.today.htmlMany", values).html, "0.5em")}
    ${r.listHtml}`}${r.endHtml}`, say(!single ? "reminderEmails.today.preheaderMany" : place ? "reminderEmails.today.preheaderAt" : "reminderEmails.today.preheader", values).text, r.locale)

  return { subject: say("reminderEmails.today.subject", values).text, html, text }
}

/**
 * Custom delay of one event (#1139): the same grouped content as the other reminders, with
 * neutral copy since the delay is not necessarily 48 h, 24 h or a few hours.
 */
export function renderReminderRule(p: NotificationPayload): RenderedEmail {
  const r = reminder(p, "rule")
  const { say, event, first, single } = r
  const hello = say("emails.hello", { firstName: r.firstName })
  const many = say("reminderEmails.rule.many", { ...event, date: first.date })
  const card = shiftCard(r)

  const text = (single
    ? compact([hello.text, say("reminderEmails.rule.text", event).text, card.text, ...r.endText])
    : [hello.text, ``, many.text, ...r.listText, ...r.endText]).join("\n")

  const html = wrap(`
    ${H2(`${hello.html} 👋`)}
    ${single
      ? `${P(say("reminderEmails.rule.html", event).html)}
    ${card.html}`
      : `${P(many.html, "0.5em")}
    ${r.listHtml}`}${r.endHtml}`, single ? shiftSummary(r) : say("reminderEmails.preheaderMany", { count: r.shifts.length, date: first.date }).text, r.locale)

  return { subject: say("reminderEmails.rule.subject", event).text, html, text }
}

// ── Rappel manuel ─────────────────────────────────────────────────────────────

export function renderManualReminder(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    organizationName: string
    eventTitle: string
    customMessage: string
    shifts: { label: string; date: string; startTime: string; endTime: string; roleName: string }[]
    editToken: string
    orgSlug?: string
    orgToken?: string
  }
  const { locale, say, own, orgLink } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle) }
  const org = orgLink(d)
  const editUrl = org?.url ?? myPageUrl(d.orgSlug, d.editToken)
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const titles = say("reminderEmails.manual.shifts", event)
  const bye = say("reminderEmails.manual.bye")

  const text = [
    hello.text,
    ``,
    d.customMessage,
    ``,
    titles.text,
    ...d.shifts.map((s) => `  • ${s.date} · ${s.label} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}`),
    ``,
    say(org ? "emails.yourPage" : "reminderEmails.manageText").text,
    editUrl,
    ...(org ? [org.scope] : []),
    ``,
    bye.text,
    d.organizationName,
  ].join("\n")

  const preheader = d.customMessage
    ? d.customMessage.slice(0, 100) + (d.customMessage.length > 100 ? "…" : "")
    : say("reminderEmails.manual.from", { ...event, organizationName: d.organizationName }).text
  const html = wrap(`
    ${H2(`${hello.html} 👋`)}
    ${d.customMessage ? `<div style="background:#f3f4f6;padding:14px;border-radius:10px;white-space:pre-wrap;margin-bottom:1.25em">${own(d.customMessage).html}</div>` : ""}
    <p style="color:#555">${titles.html}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px">
      ${d.shifts.map((s) => `
        <div style="padding:6px 0;border-bottom:1px solid #e5e7eb">
          <strong>${own(s.label).html}</strong>
          <span style="color:#666;font-size:0.9em"> · ${escapeHtml(s.date)} · ${escapeHtml(clockTime(s.startTime))}–${escapeHtml(clockTime(s.endTime))}</span>
        </div>`).join("")}
    </div>
    <p style="margin-top:1.5em">${btn(editUrl, say(org ? "emails.mySignups" : "emails.manage").html)}</p>${org?.scopeHtml ?? ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${bye.html}<br><strong>${escapeHtml(d.organizationName)}</strong></p>
  `, preheader, locale)

  return { subject: say("reminderEmails.manual.subject", event).text, html, text }
}
