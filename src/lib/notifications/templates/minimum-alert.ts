// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import type { MinimumAlertItem } from "../../minimum-alert-job"
import { clockTime } from "../../gantt-utils"
import { btn, wrap, adminStaffingUrl, type RenderedEmail } from "./shared"
import { organiserSay, shiftNameIn } from "./organiser-words"
import { emailTexts } from "./texts"

/** The most shifts listed; the rest is a count, the page has them all. */
const LISTED_MAX = 30

/** To the organisers (#1924): the shifts still under their minimum a few days before, one email per pass. */
export function renderMinimumAlert(p: NotificationPayload): RenderedEmail {
  const d = p.data as { eventId: string; eventTitle: string; items: MinimumAlertItem[] }
  const { items } = d
  const listed = items.slice(0, LISTED_MAX)
  const more = items.length - listed.length
  const one = items.length === 1
  const texts = emailTexts(p)
  const say = organiserSay(texts)
  const values = { count: items.length, event: d.eventTitle }
  const intro = say("minimum.intro", values)
  const lines = listed.map((s) => say("minimum.line", {
    shift: shiftNameIn(say, s.roleName, s.label),
    when: say("minimum.when", { day: s.day, start: clockTime(s.startTime), end: clockTime(s.endTime) }),
    people: say(s.requested > 0 ? "minimum.peopleAsked" : "minimum.people", { active: s.active, minimum: s.minimum, requested: s.requested }),
  }))
  const moreLine = more > 0 ? say("minimum.more", { count: more }) : null
  const [see, next, once] = [say("minimum.see"), say("minimum.next"), say("minimum.once")]
  const url = adminStaffingUrl(d.eventId)

  const text = [
    intro.text,
    ``,
    ...lines.map((l) => `- ${l.text}`),
    ...(moreLine ? [moreLine.text] : []),
    ``,
    see.text,
    url,
    ``,
    next.text,
    ``,
    once.text,
  ].join("\n")

  const html = wrap(`
    <p>${intro.html}</p>
    <ul style="color:#333;padding-left:1.25em">
      ${lines.map((l) => `<li style="margin:0.4em 0">${l.html}</li>`).join("")}
    </ul>
    ${moreLine ? `<p>${moreLine.html}</p>` : ""}
    <p style="margin-top:1.25em">${btn(url, see.html)}</p>
    <p style="color:#555">${next.html}</p>
    <p style="color:#555;margin-top:1.5em">${once.html}</p>
  `, say("minimum.preview", values).text, texts.locale)

  const subject = one
    ? say("minimum.subject", { ...values, day: items[0].day, shift: shiftNameIn(say, items[0].roleName, items[0].label) })
    : say("minimum.subjectMany", values)
  return { subject: subject.text, html, text }
}
