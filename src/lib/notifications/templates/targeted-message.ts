// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { myPageUrl, escapeHtml, btn, wrap, orgLinkInEmail, orgLinkScopeHtml, ORG_LINK_BUTTON_LABEL, type RenderedEmail } from "./shared"

/**
 * The targeted message (#396). Not in the catalogue yet (#648): the organisers' preview of a message
 * template renders it in the browser, which would receive every text of the catalogue.
 */
export function renderTargetedMessage(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    organizationName: string
    eventTitle: string
    subject: string
    message: string
    /** The volunteer's shifts in the audience; empty for a waitlist message. */
    shifts: { label: string; date: string; startTime: string; endTime: string }[]
    /** Absent for the waitlist: the personal page only opens confirmed registrations. */
    editToken?: string
    orgSlug?: string
    /** Invited without a shift (#481): their invitation link, to choose shifts. */
    signupUrl?: string
    orgToken?: string
  }
  const org = orgLinkInEmail(d)
  const editUrl = d.editToken ? (org?.url ?? myPageUrl(d.orgSlug, d.editToken)) : null
  const firstName = d.volunteerName.split(" ")[0]
  const subject = `${d.subject} — ${d.eventTitle}`

  const text = [
    `Hello ${firstName} !`,
    ``,
    d.message,
    ``,
    ...(d.shifts.length > 0
      ? [`Tes créneaux concernés pour ${d.eventTitle} :`, ...d.shifts.map((s) => `  • ${s.date} · ${s.label} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}`), ``]
      : []),
    ...(editUrl ? [org ? "Ta page « Mes inscriptions » :" : "Gérer tes inscriptions :", editUrl, ...(org ? [org.scope] : []), ``] : []),
    ...(d.signupUrl ? [`Choisir tes créneaux : ${d.signupUrl}`, ``] : []),
    `À très vite !`,
    d.organizationName,
  ].join("\n")

  const preheader = d.message.slice(0, 100) + (d.message.length > 100 ? "…" : "")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} ! 👋</h2>
    <p style="color:#555;margin:0 0 1em">Message envoyé par <strong>${escapeHtml(d.organizationName)}</strong> au sujet de <strong>${escapeHtml(d.eventTitle)}</strong>.</p>
    <div style="background:#f3f4f6;padding:14px;border-radius:10px;white-space:pre-wrap;margin-bottom:1.25em">${escapeHtml(d.message)}</div>
    ${d.shifts.length > 0 ? `
    <p style="color:#555">Tes créneaux concernés :</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px">
      ${d.shifts.map((s) => `
        <div style="padding:6px 0;border-bottom:1px solid #e5e7eb">
          <strong>${escapeHtml(s.label)}</strong>
          <span style="color:#666;font-size:0.9em"> · ${escapeHtml(s.date)} · ${escapeHtml(clockTime(s.startTime))}–${escapeHtml(clockTime(s.endTime))}</span>
        </div>`).join("")}
    </div>` : ""}
    ${editUrl ? `<p style="margin-top:1.5em">${btn(editUrl, org ? ORG_LINK_BUTTON_LABEL : "Gérer mes inscriptions")}</p>${org ? orgLinkScopeHtml(org) : ""}` : ""}
    ${d.signupUrl ? `<p style="margin-top:1.5em">${btn(d.signupUrl, "Choisir mes créneaux")}</p>` : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">À très vite !<br><strong>${escapeHtml(d.organizationName)}</strong></p>
  `, preheader)

  return { subject, html, text }
}
