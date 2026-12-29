// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** « Peux-tu dépanner ? » (#1927): one free place, to someone who agreed to be asked. One link, for them only. */

import type { NotificationPayload } from "../types"
import { shiftDay, shiftName, type OpenShift } from "../../open-shifts"
import { escapeHtml, btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"

export type ReplacementCallEmailData = {
  volunteerName: string
  organizationName: string
  eventTitle: string
  /** The organiser's optional words, plain text. */
  note?: string | null
  shift: Pick<OpenShift, "id" | "roleName" | "label" | "date" | "startTime" | "endTime">
  place?: string | null
  requiresApproval: boolean
  /** Several people can answer when several places are free. */
  placesFree: number
  callUrl: string
  /** The link's token, checked again right before the email leaves. */
  callToken: string
}

export function renderReplacementCall(p: NotificationPayload): RenderedEmail {
  const d = p.data as ReplacementCallEmailData
  const { locale, say, own, team, hours } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle), count: d.placesFree }
  const hello = say("emails.hello", { firstName: d.volunteerName })
  const lead = say("volunteerEmails.replacement.lead", event)
  const shift = { name: own(shiftName(d.shift)), day: shiftDay(d.shift.date), hours: hours(d.shift) }
  const place = d.place?.trim()
  const line = place ? say("volunteerEmails.replacement.shiftAt", { ...shift, place: own(place) }) : say("volunteerEmails.replacement.shift", shift)
  const how = say(d.requiresApproval ? "volunteerEmails.replacement.request" : "volunteerEmails.replacement.confirm", { ...event, team: team(d.organizationName) })
  const cannot = say("volunteerEmails.replacement.cannot")
  const stop = say("volunteerEmails.replacement.stop")
  const thanks = say("volunteerEmails.replacement.thanks")
  const note = d.note?.trim()
  const text = [
    hello.text, ``, lead.text, ...(note ? [``, note] : []), ``, line.text, ``, how.text, ``,
    say("volunteerEmails.replacement.buttonText", { url: d.callUrl }).text, ``, cannot.text, ``, thanks.text, d.organizationName, ``, stop.text,
  ].join("\n")
  const html = wrap(`
    <h1 style="margin:0 0 0.25em;font-size:1.5em">${hello.html}</h1>
    <p style="margin:0 0 1em;color:#333">${lead.html}</p>
    ${note ? `<div style="background:#f3f4f6;padding:14px;border-radius:10px;white-space:pre-wrap;margin-bottom:1em">${own(note).html}</div>` : ""}
    <p style="background:#f9fafb;border-radius:10px;padding:14px;margin:0;font-weight:600">${line.html}</p>
    <p style="margin:1em 0;color:#333">${how.html}</p>
    <p style="margin-top:1.5em">${btn(d.callUrl, say("volunteerEmails.replacement.button").html)}</p>
    <p style="color:#333">${cannot.html}</p>
    <p style="color:#555;font-size:0.85em;margin-top:2em">${thanks.html}<br><strong>${escapeHtml(d.organizationName)}</strong></p>
    <p style="color:#555;font-size:0.8em">${stop.html}</p>
  `, line.text, locale)
  return { subject: say("volunteerEmails.replacement.subject", event).text, html, text }
}
