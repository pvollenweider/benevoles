// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { myPageUrl, escapeHtml, btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"

/** The targeted message (#396): what the organiser wrote, framed by the catalogue's texts (#648). */
export function renderTargetedMessage(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    organizationName: string
    eventTitle: string
    subject: string
    message: string
    /** The volunteer's shifts in the audience; empty for a waitlist message. */
    shifts: { label: string; date: string; startTime: string; endTime: string }[]
    /** Absent for the waitlist: the personal page only opens confirmed registrations. */
    editToken?: string
    orgSlug?: string
    /** Invited without a shift (#481): their invitation link, to choose shifts. */
    signupUrl?: string
    orgToken?: string
  }
  const { locale, say, own, orgLink } = emailTexts(p)
  const org = orgLink(d)
  const editUrl = d.editToken ? (org?.url ?? myPageUrl(d.orgSlug, d.editToken)) : null
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const bye = say("volunteerEmails.targeted.bye")
  const subject = `${d.subject} — ${d.eventTitle}`

  const text = [
    hello.text,
    ``,
    d.message,
    ``,
    ...(d.shifts.length > 0
      ? [say("volunteerEmails.targeted.shiftsFor", { eventTitle: d.eventTitle }).text, ...d.shifts.map((s) => `  • ${s.date} · ${s.label} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}`), ``]
      : []),
    ...(editUrl ? [say(org ? "emails.yourPage" : "volunteerEmails.targeted.manage").text, editUrl, ...(org ? [org.scope] : []), ``] : []),
    ...(d.signupUrl ? [say("volunteerEmails.targeted.choose", { url: d.signupUrl }).text, ``] : []),
    bye.text,
    d.organizationName,
  ].join("\n")

  const preheader = d.message.slice(0, 100) + (d.message.length > 100 ? "…" : "")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${hello.html} 👋</h2>
    <p style="color:#555;margin:0 0 1em">${say("volunteerEmails.targeted.sentBy", { organizationName: d.organizationName, eventTitle: own(d.eventTitle) }).html}</p>
    <div style="background:#f3f4f6;padding:14px;border-radius:10px;white-space:pre-wrap;margin-bottom:1.25em">${own(d.message).html}</div>
    ${d.shifts.length > 0 ? `
    <p style="color:#555">${say("volunteerEmails.targeted.shifts").html}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px"><ul role="list" style="list-style:none;margin:0;padding:0">
      ${d.shifts.map((s) => `
        <li style="margin:0;padding:6px 0;border-bottom:1px solid #e5e7eb">
          <strong>${own(s.label).html}</strong>
          <span style="color:#666;font-size:0.9em"> · ${own(s.date).html} · ${escapeHtml(clockTime(s.startTime))}–${escapeHtml(clockTime(s.endTime))}</span>
        </li>`).join("")}
    </ul></div>` : ""}
    ${editUrl ? `<p style="margin-top:1.5em">${btn(editUrl, say(org ? "emails.mySignups" : "emails.manage").html)}</p>${org ? org.scopeHtml : ""}` : ""}
    ${d.signupUrl ? `<p style="margin-top:1.5em">${btn(d.signupUrl, say("volunteerEmails.targeted.chooseButton").html)}</p>` : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${bye.html}<br><strong>${escapeHtml(d.organizationName)}</strong></p>
  `, preheader, locale)

  return { subject, html, text }
}
