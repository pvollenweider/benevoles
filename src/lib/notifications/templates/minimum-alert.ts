// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import type { MinimumAlertItem } from "../../minimum-alert-job"
import { clockTime } from "../../gantt-utils"
import { escapeHtml, btn, wrap, adminStaffingUrl, type RenderedEmail } from "./shared"

/** The most shifts listed; the rest is a count, the page has them all. */
const LISTED_MAX = 30

const shiftName = (s: MinimumAlertItem) => (s.label && s.label !== s.roleName ? `${s.roleName} · ${s.label}` : s.roleName)
const when = (s: MinimumAlertItem) => `${s.day}, ${clockTime(s.startTime)}–${clockTime(s.endTime)}`
const people = (s: MinimumAlertItem) => {
  const confirmed = s.active === 0 ? "aucune inscription confirmée" : `${s.active} inscription${s.active > 1 ? "s" : ""} confirmée${s.active > 1 ? "s" : ""}`
  const pending = s.requested > 0 ? `, ${s.requested} demande${s.requested > 1 ? "s" : ""} à traiter` : ""
  return `${confirmed} pour un minimum de ${s.minimum}${pending}`
}

/** To the organisers (#1924): the shifts still under their minimum a few days before, one email per pass. */
export function renderMinimumAlert(p: NotificationPayload): RenderedEmail {
  const d = p.data as { eventId: string; eventTitle: string; items: MinimumAlertItem[] }
  const { items } = d
  const listed = items.slice(0, LISTED_MAX)
  const more = items.length - listed.length
  const one = items.length === 1
  const subject = one
    ? `Il manque du monde ${items[0].day} : ${shiftName(items[0])} — ${d.eventTitle}`
    : `${items.length} créneaux sous leur minimum — ${d.eventTitle}`
  const intro = one ? "Un créneau est encore sous son minimum de personnes" : `${items.length} créneaux sont encore sous leur minimum de personnes`
  const moreText = more > 0 ? `Et ${more} autre${more > 1 ? "s" : ""} créneau${more > 1 ? "x" : ""}, à voir sur la page.` : null
  const next = "Sur cette page, vous pouvez chercher des bénévoles, proposer les créneaux à vos membres ou traiter les demandes."
  const once = "Chaque créneau n'est signalé qu'une fois, sauf s'il atteint son minimum puis repasse dessous. Pour changer ou arrêter cette alerte : onglet « Paramètres » de l'événement, page « Informations »."
  const url = adminStaffingUrl(d.eventId)

  const text = [
    `${intro} pour ${d.eventTitle} :`,
    ``,
    ...listed.map((s) => `- ${shiftName(s)}, ${when(s)} : ${people(s)}`),
    ...(moreText ? [moreText] : []),
    ``,
    `Où manque-t-il du monde ?`,
    url,
    ``,
    next,
    ``,
    once,
  ].join("\n")

  const html = wrap(`
    <p>${escapeHtml(intro)} pour <strong>${escapeHtml(d.eventTitle)}</strong> :</p>
    <ul style="color:#333;padding-left:1.25em">
      ${listed.map((s) => `<li style="margin:0.4em 0"><strong>${escapeHtml(shiftName(s))}</strong>, ${escapeHtml(when(s))} : ${escapeHtml(people(s))}</li>`).join("")}
    </ul>
    ${moreText ? `<p>${escapeHtml(moreText)}</p>` : ""}
    <p style="margin-top:1.25em">${btn(url, "Où manque-t-il du monde ?")}</p>
    <p style="color:#555">${escapeHtml(next)}</p>
    <p style="color:#555;margin-top:1.5em">${escapeHtml(once)}</p>
  `, `${intro} pour ${d.eventTitle}.`)

  return { subject, html, text }
}
