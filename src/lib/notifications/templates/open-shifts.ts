// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Chercher des bénévoles » (#566): the open shifts an organizer proposes to a member they picked,
 * with the places left and the link to sign up. One email per person. Its texts are in the catalogue
 * (messages/<language>/invitation-emails.json).
 */

import type { NotificationPayload } from "../types"
import { shiftDay, shiftName, type OpenShift } from "../../open-shifts"
import { clockTime, crossesMidnight } from "../../gantt-utils"
import { myPageUrl, escapeHtml, btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"

export type OpenShiftsEmailData = {
  volunteerName: string
  organizationName: string
  eventTitle: string
  /** The organizer's optional words, plain text. */
  note?: string | null
  /** The selected open shifts offered to this person, in time order. */
  shifts: OpenShift[]
  /** Their invitation link, or the event page. */
  signupUrl: string
  /** With an invitation link only (#558): « pas disponible » in one click, confirmed on the page. */
  declineUrl?: string
  /** Members already registered without an invitation: their personal page too. */
  editToken?: string
  /** Per shift, the page « Je ne peux pas » (#1303), from the invitation or personal link. */
  shiftDeclineUrls?: Record<string, string>
  orgSlug?: string
}

/** The sign-up link with one shift proposed (#869): the page offers it in one click (`?creneau=`). */
export function takeShiftUrl(signupUrl: string, shiftId: string): string {
  try {
    const url = new URL(signupUrl)
    url.searchParams.set("creneau", shiftId)
    return url.toString()
  } catch {
    return `${signupUrl}${signupUrl.includes("?") ? "&" : "?"}creneau=${encodeURIComponent(shiftId)}`
  }
}

/** « Bar, 4 juillet »: tells the « Je prends ce créneau » links apart when several are listed. */
function takeLabel(s: OpenShift): string {
  const day = new Date(`${String(s.date).slice(0, 10)}T12:00:00Z`).toLocaleDateString("fr-CH", { day: "numeric", month: "long", timeZone: "UTC" })
  return `${s.label !== s.roleName ? `${s.roleName}, ${s.label}` : s.roleName}, ${day}`
}

export function renderOpenShifts(p: NotificationPayload): RenderedEmail {
  const d = p.data as OpenShiftsEmailData
  const { locale, say, own } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle), count: d.shifts.length }
  const several = d.shifts.length > 1
  const editUrl = d.editToken ? myPageUrl(d.orgSlug, d.editToken) : null
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const lead = say("invitationEmails.openShifts.lead", event)
  const titles = say("invitationEmails.openShifts.shifts", event)
  const thanks = say("invitationEmails.openShifts.thanks")
  const lines = d.shifts.map((s) => {
    const hours = say(crossesMidnight(s.startTime, s.endTime) ? "emails.hoursNextDay" : "common.timeRange", { start: clockTime(s.startTime), end: clockTime(s.endTime) })
    return say("invitationEmails.openShifts.shift", { name: own(shiftName(s)), day: shiftDay(s.date), hours, places: s.placesLeft })
  })
  const note = d.note?.trim()

  const text = [
    hello.text,
    ``,
    lead.text,
    ...(note ? [``, note] : []),
    ``,
    titles.text,
    ...d.shifts.flatMap((s, i) => {
      const declineUrl = d.shiftDeclineUrls?.[s.id]
      return [
        `- ${lines[i].text}`,
        `  ${say("invitationEmails.openShifts.takeText", { url: takeShiftUrl(d.signupUrl, s.id) }).text}`,
        ...(declineUrl ? [`  ${say("invitationEmails.openShifts.cannotText", { url: declineUrl }).text}`] : []),
      ]
    }),
    ``,
    say(several ? "invitationEmails.openShifts.allText" : "invitationEmails.openShifts.signUpText", { url: d.signupUrl }).text,
    ...(editUrl ? [say("invitationEmails.openShifts.signupsText", { url: editUrl }).text] : []),
    ...(d.declineUrl ? [``, say("invitationEmails.openShifts.declineText", { url: d.declineUrl }).text] : []),
    ``,
    thanks.text,
    d.organizationName,
  ].join("\n")

  const link = (href: string, style = "color:#2563eb") => (label: string) => `<a href="${escapeHtml(href)}" style="${style}">${label}</a>`
  const html = wrap(`
    <h1 style="margin:0 0 0.25em;font-size:1.5em">${hello.html}</h1>
    <p style="margin:0 0 1em;color:#333">${lead.html}</p>
    ${note ? `<div style="background:#f3f4f6;padding:14px;border-radius:10px;white-space:pre-wrap;margin-bottom:1em">${own(note).html}</div>` : ""}
    <p style="color:#555;margin-bottom:0.5em">${titles.html}</p>
    <ul style="background:#f9fafb;border-radius:10px;padding:12px 16px 12px 32px;margin:0">
      ${d.shifts.map((s, i) => {
        const declineUrl = d.shiftDeclineUrls?.[s.id]
        const take = several ? say("invitationEmails.openShifts.takeOne", { shift: takeLabel(s) }) : say("invitationEmails.openShifts.take")
        return `<li style="padding:4px 0">${lines[i].html}<br>${link(takeShiftUrl(d.signupUrl, s.id), "color:#1d4ed8;font-weight:600")(take.html)}${declineUrl ? ` · ${link(declineUrl)(say("invitationEmails.openShifts.cannot").html)}` : ""}</li>`
      }).join("")}
    </ul>
    <p style="margin-top:1.5em">${btn(d.signupUrl, say(several ? "invitationEmails.openShifts.all" : "invitationEmails.openShifts.choose").html)}</p>
    ${editUrl ? `<p style="font-size:0.9em">${link(editUrl)(say("invitationEmails.openShifts.signups").html)}</p>` : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${thanks.html}<br><strong>${escapeHtml(d.organizationName)}</strong></p>
    ${d.declineUrl ? `<p style="color:#666;font-size:0.8em">${say("invitationEmails.openShifts.declineHtml", {}, { link: link(d.declineUrl) }).html}</p>` : ""}
  `, lines[0].text, locale)

  return { subject: say("invitationEmails.openShifts.subject", event).text, html, text }
}
