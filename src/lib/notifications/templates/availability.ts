// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Dated availability (#1146): the request sent to a member, with their own link « Indiquer mes
 * disponibilités ». The link opens a page; nothing is ever answered by following it.
 */

import type { NotificationPayload } from "../types"
import { availabilityPageUrl, escapeHtml, btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"

export type AvailabilityRequestData = {
  firstName: string
  organizationName: string
  eventTitle: string
  /** « du vendredi 10 au dimanche 12 juillet », or « le samedi 4 juillet ». */
  datesLabel: string
  /** « dimanche 28 juin à 23h59 », or null without a deadline. */
  deadlineLabel: string | null
  orgSlug: string
  token: string
  /** A reminder to someone who has not answered yet. */
  reminder?: boolean
}

export function renderAvailabilityRequest(p: NotificationPayload): RenderedEmail {
  const d = p.data as AvailabilityRequestData
  const url = availabilityPageUrl(d.orgSlug, d.token)
  const { locale, say, own, team } = emailTexts(p)
  const values = { eventTitle: own(d.eventTitle), organizationName: d.organizationName, dates: d.datesLabel }
  const hello = say("emails.bonjour", { firstName: d.firstName })
  const lead = say(d.reminder ? "volunteerEmails.availability.leadReminder" : "volunteerEmails.availability.lead", values)
  const how = say("volunteerEmails.availability.how")
  const deadline = d.deadlineLabel ? say("volunteerEmails.availability.deadline", { deadline: d.deadlineLabel }) : say("volunteerEmails.availability.anytime")
  const notice = say("volunteerEmails.availability.notice", { team: team(d.organizationName) })
  const thanks = say("volunteerEmails.availability.thanks")
  const text = [
    hello.text,
    ``,
    lead.text,
    how.text,
    deadline.text,
    ``,
    say("volunteerEmails.availability.buttonText").text,
    url,
    ``,
    notice.text,
    ``,
    thanks.text,
    d.organizationName,
  ].join("\n")
  const html = wrap(`
    ${[hello, lead, how, deadline].map((x) => `<p style="margin:0 0 0.75em">${x.html}</p>`).join("\n    ")}
    <p style="margin-top:1.25em">${btn(url, say("volunteerEmails.availability.button").html)}</p>
    <p style="color:#555;font-size:0.85em;margin-top:1.25em">${notice.html}</p>
    <p style="margin-top:1.25em">${thanks.html}<br>${escapeHtml(d.organizationName)}</p>
  `, lead.text, locale)
  return { subject: say(d.reminder ? "volunteerEmails.availability.subjectReminder" : "volunteerEmails.availability.subject", values).text, text, html }
}
