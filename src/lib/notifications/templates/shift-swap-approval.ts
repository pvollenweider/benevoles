// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { spokenShift } from "../../spoken-time"
import { frenchTimes } from "../../spoken-time-answer"
import type { NotificationPayload } from "../types"
import type { SwapShiftPart } from "./shift-swaps"
import { BASE_URL, btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"

/** To each active organiser: a swap waits for their approval before its deadline. */
export function renderShiftSwapApprovalNeeded(p: NotificationPayload): RenderedEmail {
  const d = p.data as { eventId: string; eventTitle: string; requester: { name: string; shift: SwapShiftPart }; counterpart: { name: string; shift: SwapShiftPart }; deadline: string }
  const url = `${BASE_URL}/admin/events/${encodeURIComponent(d.eventId)}/registrations#echanges`
  const { locale, of } = emailTexts(p)
  const say = of("organiserEmails")
  const values = { event: d.eventTitle, deadline: d.deadline }
  const [hello, intro] = [say("hello"), say("swap.intro", values)]
  const line = (name: string, gives: SwapShiftPart, receives: SwapShiftPart) => say("swap.line", { name, gives: spokenShift(frenchTimes, gives), receives: spokenShift(frenchTimes, receives) })
  const lines = [line(d.requester.name, d.requester.shift, d.counterpart.shift), line(d.counterpart.name, d.counterpart.shift, d.requester.shift)]
  const text = [hello.text, ``, intro.text, ``, ...lines.map((l) => `- ${l.text}`), ``, say("swap.decideText").text, url].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${hello.html}</h2>
    <p style="color:#555">${intro.html}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em">${lines.map((l) => `<li>${l.html}</li>`).join("")}</ul>
    <p style="margin-top:1.5em">${btn(url, say("swap.decide").html)}</p>
  `, intro.text, locale)
  return { subject: say("swap.subject", values).text, html, text }
}
