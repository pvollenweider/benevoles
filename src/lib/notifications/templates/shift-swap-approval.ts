// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { spokenShift } from "../../spoken-time"
import { frenchTimes } from "../../spoken-time-answer"
import type { NotificationPayload } from "../types"
import type { SwapShiftPart } from "./shift-swaps"
import { BASE_URL, escapeHtml, btn, wrap, type RenderedEmail } from "./shared"

/** To each active organiser: a swap waits for their approval before its deadline. */
export function renderShiftSwapApprovalNeeded(p: NotificationPayload): RenderedEmail {
  const d = p.data as { eventId: string; eventTitle: string; requester: { name: string; shift: SwapShiftPart }; counterpart: { name: string; shift: SwapShiftPart }; deadline: string }
  const url = `${BASE_URL}/admin/events/${encodeURIComponent(d.eventId)}/registrations#echanges`
  const subject = `Échange de créneaux à valider : ${d.eventTitle}`
  const intro = `Deux bénévoles de ${d.eventTitle} se sont mis d'accord pour échanger leurs créneaux. L'échange attend votre validation avant le ${d.deadline} ; rien ne change d'ici là.`
  const line = (who: string, gives: SwapShiftPart, receives: SwapShiftPart) => `${who} cède ${spokenShift(frenchTimes, gives)} et reçoit ${spokenShift(frenchTimes, receives)}.`
  const lines = [line(d.requester.name, d.requester.shift, d.counterpart.shift), line(d.counterpart.name, d.counterpart.shift, d.requester.shift)]
  const text = [`Bonjour,`, ``, intro, ``, ...lines.map((l) => `- ${l}`), ``, `Valider ou refuser l'échange :`, url].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Bonjour,</h2>
    <p style="color:#555">${escapeHtml(intro)}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>
    <p style="margin-top:1.5em">${btn(url, "Valider ou refuser l'échange")}</p>
  `, intro)
  return { subject, html, text }
}
