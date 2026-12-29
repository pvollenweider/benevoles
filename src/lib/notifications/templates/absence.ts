// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { absenceDayWithYear } from "../../volunteer-absence-copy"
import { btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"

/** One date of the email: cancelled, or kept because its cancellation deadline has passed. */
export type AbsenceEmailDate = { day: string; eventTitle: string; roleName: string; startTime: string; endTime: string }

export type AbsenceRecordedData = {
  volunteerName: string
  organizationName: string
  fromDay: string
  untilDay: string
  /** The dates of an absence the organisation moved, not a new one. */
  changed: boolean
  cancelled: AbsenceEmailDate[]
  kept: AbsenceEmailDate[]
  orgSlug?: string
  orgToken?: string | null
}

const dateLine = (x: AbsenceEmailDate) =>
  `${absenceDayWithYear(x.day)}, ${clockTime(x.startTime)}–${clockTime(x.endTime)}, ${x.eventTitle}, ${x.roleName}`

/**
 * An absence the organisation recorded for the person (#1923): one email for every event, in
 * place of the per-event withdrawal confirmations, so the person learns why the dates went and
 * which ones stay. Sent even when nothing was cancelled: the absence itself concerns them.
 */
export function renderAbsenceRecorded(p: NotificationPayload): RenderedEmail {
  const d = p.data as AbsenceRecordedData
  const { locale, say, own, team: teamOf, orgLink } = emailTexts(p)
  const team = teamOf(d.organizationName)
  const hello = say("emails.bonjour", { firstName: String(d.volunteerName ?? "").split(" ")[0] })
  // « du lundi 10 mars 2031 au mardi 15 avril 2031 », « le lundi 10 mars 2031 ».
  const range = d.fromDay === d.untilDay
    ? say("volunteerEmails.absence.oneDay", { day: absenceDayWithYear(d.fromDay) })
    : say("volunteerEmails.absence.range", { from: absenceDayWithYear(d.fromDay), until: absenceDayWithYear(d.untilDay) })
  const sort = (xs: AbsenceEmailDate[]) => [...(xs ?? [])].sort((a, b) => a.day.localeCompare(b.day) || a.startTime.localeCompare(b.startTime))
  const cancelled = sort(d.cancelled)
  const kept = sort(d.kept)
  const org = orgLink(d)
  const lead = say(d.changed ? "volunteerEmails.absence.leadChanged" : "volunteerEmails.absence.lead", { range, team })
  const cancelledTitle = say("volunteerEmails.absence.cancelled", { count: cancelled.length })
  const keptTitle = say("volunteerEmails.absence.kept", { count: kept.length, team })
  const series = say("volunteerEmails.absence.series")
  const wrong = say("volunteerEmails.absence.wrong", { team })

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    cancelledTitle.text,
    ...cancelled.map((x) => `- ${dateLine(x)}`),
    ...(kept.length > 0 ? [``, keptTitle.text, ...kept.map((x) => `- ${dateLine(x)}`)] : []),
    ``,
    series.text,
    ...(org ? [``, say("volunteerEmails.absence.page").text, org.url, org.scope] : []),
    ``,
    wrong.text,
  ].join("\n")

  const list = (xs: AbsenceEmailDate[]) => `<ul style="color:#333;padding-left:1.25em">${xs.map((x) => `<li style="margin:0.4em 0">${own(dateLine(x)).html}</li>`).join("")}</ul>`
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p style="color:#333">${lead.html}</p>
    <p style="color:#555">${cancelledTitle.html}</p>
    ${cancelled.length > 0 ? list(cancelled) : ""}
    ${kept.length > 0 ? `<p style="color:#555">${keptTitle.html}</p>${list(kept)}` : ""}
    <p style="color:#555;margin-top:1.25em">${series.html}</p>
    ${org ? `<p style="margin-top:1.5em">${btn(org.url, say("emails.mySignups").html)}</p>${org.scopeHtml}` : ""}
    <p style="color:#555;margin-top:1.25em">${wrong.html}</p>
  `, lead.text, locale)

  return { subject: say(d.changed ? "volunteerEmails.absence.subjectChanged" : "volunteerEmails.absence.subject", { organizationName: d.organizationName }).text, html, text }
}
