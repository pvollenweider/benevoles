// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Waitlist: confirmation of the place in line. The offered place is in waitlist-offer.ts.
 */

import type { NotificationPayload } from "../types"
import { WAITLIST_STEPS } from "../../waitlist-copy"
import { clockTime } from "../../gantt-utils"
import { escapeHtml, wrap, type RenderedEmail } from "./shared"
import { absenceNoticeHtml, ABSENCE_NOTICE_PREFIX } from "./registration"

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
  const firstName = d.volunteerName.split(" ")[0]
  const subject = `Liste d'attente — ${d.eventTitle}`
  const text = [
    `Hello ${firstName} !`,
    ``,
    `Tu es sur la liste d'attente pour le créneau "${d.shiftLabel}" (${d.shiftDate} · ${clockTime(d.shiftStart)}–${clockTime(d.shiftEnd)}).`,
    `Position : ${d.waitingPosition}`,
    ``,
    ...(d.absenceNotice ? [`${ABSENCE_NOTICE_PREFIX}${d.absenceNotice}`, ``] : []),
    `Comment ça marche :`,
    ...WAITLIST_STEPS.map((s, i) => `${i + 1}. ${s}`),
  ].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} ! 🕐</h2>
    <p style="color:#555;margin:0 0 1em">Tu es sur la liste d'attente pour <strong>${escapeHtml(d.eventTitle)}</strong>.</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px;line-height:2">
      <div>📋 ${escapeHtml(d.shiftLabel)}</div>
      <div>📅 ${escapeHtml(d.shiftDate)}</div>
      <div>🕐 ${escapeHtml(clockTime(d.shiftStart))}–${escapeHtml(clockTime(d.shiftEnd))}</div>
      <div>Position : <strong>#${d.waitingPosition}</strong></div>
    </div>${d.absenceNotice ? `
    ${absenceNoticeHtml(d.absenceNotice)}` : ""}
    <h3 style="margin:1.25em 0 0.25em;font-size:1em">Comment ça marche</h3>
    <ol style="color:#555;margin:0;padding-left:1.25em;line-height:1.6">${WAITLIST_STEPS.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
  `, `Tu es en position #${d.waitingPosition} — on te prévient dès qu'une place se libère.`)
  return { subject, html, text }
}
