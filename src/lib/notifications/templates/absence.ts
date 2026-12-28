// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { escapeHtml } from "@/lib/html-escape"
import { absenceDayWithYear } from "../../volunteer-absence-copy"
import { btn, orgLinkInEmail, orgLinkScopeHtml, ORG_LINK_BUTTON_LABEL, teamName, wrap, type RenderedEmail } from "./shared"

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

/** « du lundi 10 mars 2031 au mardi 15 avril 2031 », « le lundi 10 mars 2031 ». */
export function absenceEmailRange(fromDay: string, untilDay: string): string {
  return fromDay === untilDay
    ? `le ${absenceDayWithYear(fromDay)}`
    : `du ${absenceDayWithYear(fromDay)} au ${absenceDayWithYear(untilDay)}`
}

/**
 * An absence the organisation recorded for the person (#1923): one email for every event, in
 * place of the per-event withdrawal confirmations, so the person learns why the dates went and
 * which ones stay. Sent even when nothing was cancelled: the absence itself concerns them.
 */
export function renderAbsenceRecorded(p: NotificationPayload): RenderedEmail {
  const d = p.data as AbsenceRecordedData
  const firstName = String(d.volunteerName ?? "").split(" ")[0]
  const range = absenceEmailRange(d.fromDay, d.untilDay)
  const sort = (xs: AbsenceEmailDate[]) => [...(xs ?? [])].sort((a, b) => a.day.localeCompare(b.day) || a.startTime.localeCompare(b.startTime))
  const cancelled = sort(d.cancelled)
  const kept = sort(d.kept)
  const org = orgLinkInEmail(d)
  const lead = d.changed
    ? `Les dates de ton absence ont été modifiées par ${teamName(d)} : désormais ${range}.`
    : `Ton absence ${range} a été enregistrée par ${teamName(d)}.`
  const cancelledTitle = cancelled.length === 0
    ? "Tu n'avais aucune inscription à annuler sur ces dates."
    : cancelled.length === 1 ? "Cette inscription a été annulée :" : `Ces ${cancelled.length} inscriptions ont été annulées :`
  const keptTitle = kept.length === 1
    ? `Celle-ci reste, son délai d'annulation est passé. Si tu ne peux pas venir, préviens ${teamName(d)} :`
    : `Celles-ci restent, leur délai d'annulation est passé. Si tu ne peux pas venir, préviens ${teamName(d)} :`
  const series = "Pendant ton absence, tes inscriptions à toutes les dates d'un créneau n'ajoutent pas de date ; elles reprennent seules après."
  const wrong = `Une erreur ? Réponds à cet email pour prévenir ${teamName(d)}.`
  const subject = `${d.changed ? "Absence modifiée" : "Absence enregistrée"} : ${d.organizationName}`

  const text = [
    `Bonjour ${firstName},`,
    ``,
    lead,
    ``,
    cancelledTitle,
    ...cancelled.map((x) => `- ${dateLine(x)}`),
    ...(kept.length > 0 ? [``, keptTitle, ...kept.map((x) => `- ${dateLine(x)}`)] : []),
    ``,
    series,
    ...(org ? [``, `${ORG_LINK_BUTTON_LABEL} :`, org.url, org.scope] : []),
    ``,
    wrong,
  ].join("\n")

  const list = (xs: AbsenceEmailDate[]) => `<ul style="color:#333;padding-left:1.25em">${xs.map((x) => `<li style="margin:0.4em 0">${escapeHtml(dateLine(x))}</li>`).join("")}</ul>`
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">Bonjour ${escapeHtml(firstName)},</h2>
    <p style="color:#333">${escapeHtml(lead)}</p>
    <p style="color:#555">${escapeHtml(cancelledTitle)}</p>
    ${cancelled.length > 0 ? list(cancelled) : ""}
    ${kept.length > 0 ? `<p style="color:#555">${escapeHtml(keptTitle)}</p>${list(kept)}` : ""}
    <p style="color:#555;margin-top:1.25em">${escapeHtml(series)}</p>
    ${org ? `<p style="margin-top:1.5em">${btn(org.url, ORG_LINK_BUTTON_LABEL)}</p>${orgLinkScopeHtml(org)}` : ""}
    <p style="color:#555;margin-top:1.25em">${escapeHtml(wrong)}</p>
  `, lead)

  return { subject, html, text }
}
