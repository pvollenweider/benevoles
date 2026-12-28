// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** « Peux-tu dépanner ? » (#1927): one free place, to someone who agreed to be asked. One link, for them only. */

import type { NotificationPayload } from "../types"
import { shiftDay, shiftHours, shiftName, type OpenShift } from "../../open-shifts"
import { REPLACEMENT_CALL_SUBJECT } from "../../replacement-send"
import { escapeHtml, btn, wrap, teamName, type RenderedEmail } from "./shared"

export type ReplacementCallEmailData = {
  volunteerName: string
  organizationName: string
  eventTitle: string
  /** The organiser's optional words, plain text. */
  note?: string | null
  shift: Pick<OpenShift, "id" | "roleName" | "label" | "date" | "startTime" | "endTime">
  place?: string | null
  requiresApproval: boolean
  /** Several people can answer when several places are free. */
  placesFree: number
  callUrl: string
  /** The link's token, checked again right before the email leaves. */
  callToken: string
}

export function renderReplacementCall(p: NotificationPayload): RenderedEmail {
  const d = p.data as ReplacementCallEmailData
  const subject = `${d.eventTitle} : ${REPLACEMENT_CALL_SUBJECT.charAt(0).toLowerCase()}${REPLACEMENT_CALL_SUBJECT.slice(1)}`
  const line = [shiftName(d.shift), shiftDay(d.shift.date), shiftHours(d.shift), d.place?.trim()].filter(Boolean).join(", ")
  const several = d.placesFree > 1
  const intro = `Tu as indiqué que tu peux dépanner pour « ${d.eventTitle} ». ${several ? "Des places sont libres" : "Une place est libre"} :`
  const how = `Ouvrir le lien ne t'engage à rien. ${
    d.requiresApproval
      ? several
        ? `Les premières personnes qui demandent une place passent en premier. Les demandes sont ensuite acceptées ou refusées par ${teamName(d)}. S'il n'y en a plus, ce sera indiqué.`
        : `La première personne qui demande la place passe en premier. Sa demande est ensuite acceptée ou refusée par ${teamName(d)}. Si quelqu'un l'a déjà demandée, ce sera indiqué.`
      : several
        ? "Les premières personnes qui confirment ont les places. S'il n'y en a plus, ce sera indiqué."
        : "La première personne qui confirme a la place. Si elle est déjà prise, ce sera indiqué."
  }`
  const cannot = "Tu ne peux pas ? Ignore simplement ce message."
  const stop = "Pour ne plus recevoir ces propositions pour cet événement, ouvre le lien : l'option est en bas de la page."
  const note = d.note?.trim()
  const text = [
    `Hello ${d.volunteerName} !`, ``, intro, ...(note ? [``, note] : []), ``, line, ``, how, ``,
    `Voir le créneau et répondre : ${d.callUrl}`, ``, cannot, ``, `Merci !`, d.organizationName, ``, stop,
  ].join("\n")
  const html = wrap(`
    <h1 style="margin:0 0 0.25em;font-size:1.5em">Hello ${escapeHtml(d.volunteerName)} !</h1>
    <p style="margin:0 0 1em;color:#333">${escapeHtml(intro)}</p>
    ${note ? `<div style="background:#f3f4f6;padding:14px;border-radius:10px;white-space:pre-wrap;margin-bottom:1em">${escapeHtml(note)}</div>` : ""}
    <p style="background:#f9fafb;border-radius:10px;padding:14px;margin:0;font-weight:600">${escapeHtml(line)}</p>
    <p style="margin:1em 0;color:#333">${escapeHtml(how)}</p>
    <p style="margin-top:1.5em">${btn(d.callUrl, "Voir le créneau et répondre")}</p>
    <p style="color:#333">${escapeHtml(cannot)}</p>
    <p style="color:#555;font-size:0.85em;margin-top:2em">Merci !<br><strong>${escapeHtml(d.organizationName)}</strong></p>
    <p style="color:#555;font-size:0.8em">${escapeHtml(stop)}</p>
  `, line)
  return { subject, html, text }
}
