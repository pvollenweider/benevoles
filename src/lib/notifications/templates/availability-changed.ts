// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { semicolon } from "@/i18n/current"
import { spokenShift } from "@/lib/spoken-time"
import { timesTexts } from "@/lib/spoken-time-answer"
import type { NotificationPayload } from "../types"
import { digestItems } from "../digest-items"
import { BASE_URL, btn, wrap, type RenderedEmail } from "./shared"
import { organiserSay } from "./organiser-words"
import { emailTexts } from "./texts"

/**
 * A person with a published mission corrected their availability (#1146, lot C; owner decision of
 * 2026-10-30): one email per event and organiser, grouped over 10 minutes. Each person once, with the
 * missions that ended up outside their new answer, if any (the stronger wording). Never the ranges:
 * the organisers read them on the event's page. Nobody was moved or cancelled.
 */
export type AvailabilityChangeItem = {
  volunteerName: string
  /** The missions in French words: what an email queued before `missions` existed still shows. */
  outside: string[]
  missions?: { roleName: string; date: string; startTime: string; endTime: string }[]
}

export const availabilityAdminUrl = (eventId: string) => `${BASE_URL}/admin/events/${eventId}/availability/drafts`

export function renderAvailabilityChanged(p: NotificationPayload): RenderedEmail {
  const data = p.data as Record<string, unknown>
  const items = digestItems<AvailabilityChangeItem>(data).filter((i) => i?.volunteerName)
  const eventTitle = String(data.eventTitle)
  const url = availabilityAdminUrl(String(data.eventId))
  const outside = items.some((i) => i.outside.length > 0)
  const texts = emailTexts(p)
  const say = organiserSay(texts)
  const subject = say(outside ? "availability.subjectOutside" : "availability.subject", { count: items.length, event: eventTitle }).text
  const heading = say("availability.intro", { event: eventTitle })
  const footer = say("availability.footer")
  const lines = items.map((i) => {
    const missions = i.missions && i.missions.length >= i.outside.length ? i.missions.map((m) => spokenShift(timesTexts, m)) : i.outside
    return {
      outside: missions.length > 0,
      line: say(missions.length > 0 ? "availability.outside" : "availability.inside", { name: i.volunteerName, count: missions.length, missions: missions.join(semicolon()) }),
    }
  })
  const text = [heading.text, "", ...lines.map((l) => `- ${l.line.text}`), "", footer.text, "", say("availability.seeText").text, url].join("\n")
  const html = wrap(`
    <p>${heading.html}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.25em 0 0.75em">${lines.map((l) => `<li style="margin:0.3em 0">${l.outside ? `<strong>${l.line.html}</strong>` : l.line.html}</li>`).join("")}</ul>
    <p style="color:#555">${footer.html}</p>
    <p style="margin-top:1.25em">${btn(url, say("availability.see").html)}</p>
  `, subject, texts.locale)
  return { subject, html, text }
}
