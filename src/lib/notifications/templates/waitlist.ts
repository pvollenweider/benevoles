// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Waitlist: confirmation of the place in line. The offered place is in waitlist-offer.ts.
 */

import type { NotificationPayload } from "../types"
import { WAITLIST_OFFER_HOURS } from "../../waitlist-copy"
import { clockTime } from "../../gantt-utils"
import { escapeHtml, wrap, type RenderedEmail } from "./shared"
import { absenceNoticeHtml } from "./registration"
import { emailTexts } from "./texts"

// ── Liste d'attente : confirmation ───────────────────────────────────────────

export function renderWaitlistConfirmation(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    shiftLabel: string
    shiftDate: string
    shiftStart: string
    shiftEnd: string
    waitingPosition: number
    orgSlug?: string
    eventSlug?: string
    /** The shift falls during the person's absence (#1923): no place is offered meanwhile. */
    absenceNotice?: string
  }
  const { locale, say, own } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle) }
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const hours = `${clockTime(d.shiftStart)}–${clockTime(d.shiftEnd)}`
  const position = say("registrationEmails.waitlisted.position", { position: { text: `${d.waitingPosition}`, html: `<strong>#${d.waitingPosition}</strong>` } })
  const absence = d.absenceNotice ? say("emails.absence", { notice: own(d.absenceNotice) }) : null
  const steps = (["notConfirmed", "order", "offer", "accept", "noAnswer"] as const).map((step) => say(`waitlistSteps.${step}`, { hours: WAITLIST_OFFER_HOURS }))
  const text = [
    hello.text,
    ``,
    say("registrationEmails.waitlisted.leadText", { shiftLabel: d.shiftLabel, when: `${d.shiftDate} · ${hours}` }).text,
    position.text,
    ``,
    ...(absence ? [absence.text, ``] : []),
    say("registrationEmails.waitlisted.howText").text,
    ...steps.map((s, i) => `${i + 1}. ${s.text}`),
  ].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${hello.html} 🕐</h2>
    <p style="color:#555;margin:0 0 1em">${say("registrationEmails.waitlisted.leadHtml", event).html}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px;line-height:2">
      <div>📋 ${own(d.shiftLabel).html}</div>
      <div>📅 ${escapeHtml(d.shiftDate)}</div>
      <div>🕐 ${escapeHtml(hours)}</div>
      <div>${position.html}</div>
    </div>${absence ? `
    ${absenceNoticeHtml(absence.html)}` : ""}
    <h3 style="margin:1.25em 0 0.25em;font-size:1em">${say("registrationEmails.waitlisted.howHtml").html}</h3>
    <ol style="color:#555;margin:0;padding-left:1.25em;line-height:1.6">${steps.map((s) => `<li>${s.html}</li>`).join("")}</ol>
  `, say("registrationEmails.waitlisted.preheader", { position: d.waitingPosition }).text, locale)
  return { subject: say("registrationEmails.waitlisted.subject", event).text, html, text }
}
