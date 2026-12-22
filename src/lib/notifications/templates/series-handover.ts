// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { escapeHtml } from "@/lib/html-escape"
import { absenceDayWithYear } from "../../volunteer-absence-copy"
import { btn, wrap, type RenderedEmail } from "./shared"

export type SeriesHandoverOfferData = {
  holderName: string
  eventTitle: string
  organizationName: string
  roleName: string
  startTime: string
  endTime: string
  /** The confirmed dates that would pass, "YYYY-MM-DD". */
  days: string[]
  /** "YYYY-MM-DD" of the last day the link works (organisation's calendar). */
  expiresDay: string
  url: string
}

/** How many dates the email lists before « et N autres ». */
const LISTED = 8

/**
 * The person a volunteer names to take over their series (#1923, lot 5d). Addressed to whoever
 * holds the address, member or not: it says nothing of the organisation's records, only who asks
 * and what. Nothing happens unless they open the link and accept.
 */
export function renderSeriesHandoverOffer(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverOfferData
  const days = [...(d.days ?? [])].sort()
  const hours = `${clockTime(d.startTime)}–${clockTime(d.endTime)}`
  const subject = `${d.holderName} te propose de reprendre son créneau : ${d.eventTitle}`
  const lead = `${d.holderName} est inscrit à toutes les dates du créneau ${d.roleName} (${hours}) de ${d.eventTitle}, chez ${d.organizationName}, et te propose de le reprendre.`
  const listTitle = days.length === 1 ? "La date qui passerait à toi :" : `Les ${days.length} dates confirmées qui passeraient à toi :`
  const shown = days.slice(0, LISTED).map((day) => absenceDayWithYear(day))
  const more = days.length > LISTED ? `et ${days.length - LISTED} autre${days.length - LISTED > 1 ? "s" : ""}` : null
  const how = "Ouvre la proposition pour voir les détails et accepter. Rien ne change tant que tu n'as pas accepté ; les dates suivantes s'ajouteront ensuite comme pour toute inscription à toutes les dates."
  const expiry = `Le lien fonctionne jusqu'au ${absenceDayWithYear(d.expiresDay)}.`
  const notYou = "Tu ne veux pas, ou tu ne connais pas cette personne ? Ignore cet email, ou refuse depuis le lien : personne ne sera inscrit à ta place."
  const label = "Voir la proposition"

  const text = [
    `Bonjour,`,
    ``,
    lead,
    ``,
    listTitle,
    ...shown.map((s) => `- ${s}`),
    ...(more ? [`- ${more}`] : []),
    ``,
    how,
    ``,
    `${label} :`,
    d.url,
    expiry,
    ``,
    notYou,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">Bonjour,</h2>
    <p style="color:#333">${escapeHtml(lead)}</p>
    <p style="color:#555">${escapeHtml(listTitle)}</p>
    <ul style="color:#333;padding-left:1.25em">${shown.map((s) => `<li style="margin:0.4em 0">${escapeHtml(s)}</li>`).join("")}${more ? `<li style="margin:0.4em 0">${escapeHtml(more)}</li>` : ""}</ul>
    <p style="color:#333">${escapeHtml(how)}</p>
    <p style="margin-top:1.5em">${btn(d.url, label)}</p>
    <p style="color:#555">${escapeHtml(expiry)}</p>
    <p style="color:#555;margin-top:1.25em">${escapeHtml(notYou)}</p>
  `, lead)

  return { subject, html, text }
}
