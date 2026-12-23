// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { escapeHtml } from "@/lib/html-escape"
import { SERIES_CALENDAR_HINT, seriesActionLabel, seriesDay, seriesReminderLine, seriesRhythm, seriesRecapState, seriesSlotHint, seriesStopLabel, seriesTitle, seriesUntil, type SeriesPattern } from "../../registration-series-copy"
import { btn, myPageUrl, wrap, type RenderedEmail } from "./shared"
import { digestMonthName, digestStateText, type DigestLine, type DigestSection } from "../../series-digest"

/**
 * Recap of one scheduled pass of a series (#1921): the dates it added or could not add, oldest
 * first, and the personal page. Never for the creation pass, which the page reports itself.
 */
type RecapDate = { day: string; outcome: string; reason: string | null }

export function renderSeriesRecap(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string; eventTitle: string; pattern: SeriesPattern; roleName: string; startTime: string; endTime: string
    dates: RecapDate[]; orgSlug?: string; editToken?: string | null
    /** #1933; absent in a payload queued before it. */
    reminder?: "none" | "eve" | "monthly"
    /** « La veille » chosen but this event sends none (#1933). */
    eveUnavailable?: boolean
    /** The series' first recap: say where to put the dates in a calendar. */
    calendarHint?: boolean
  }
  const firstName = String(d.volunteerName ?? "").split(" ")[0]
  const title = seriesTitle(d.pattern, d.roleName)
  const hours = `${clockTime(d.startTime)}–${clockTime(d.endTime)}`
  const dates = [...d.dates].sort((a, b) => a.day.localeCompare(b.day))
  const n = dates.length
  const subject = `${title} : ${n} ${n === 1 ? "nouvelle date" : "nouvelles dates"} — ${d.eventTitle}`
  const url = d.editToken ? myPageUrl(d.orgSlug, d.editToken) : null
  const line = (x: RecapDate) => `${seriesDay(x.day)} : ${seriesRecapState(x)}`
  const stop = `Pour ne plus venir, « ${seriesStopLabel(d.pattern)} » sur ta page.`
  const reminder = d.reminder ? seriesReminderLine(d.reminder, d.eveUnavailable === true) : null
  const calendar = d.calendarHint && url ? SERIES_CALENDAR_HINT : null

  const text = [
    `Bonjour ${firstName},`,
    ``,
    `${n === 1 ? "Une nouvelle date de ta série" : `${n} nouvelles dates de ta série`} « ${title} » (${hours}) pour ${d.eventTitle} :`,
    ``,
    ...dates.map((x) => `- ${line(x)}`),
    ``,
    ...(url ? [`Voir mes dates :`, url, ``] : []),
    ...(calendar ? [calendar, ``] : []),
    ...(reminder ? [reminder, ``] : []),
    stop,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">Bonjour ${escapeHtml(firstName)},</h2>
    <p style="color:#555">${n === 1 ? "Une nouvelle date de ta série" : `${n} nouvelles dates de ta série`} <strong>« ${escapeHtml(title)} »</strong> (${escapeHtml(hours)}) pour <strong>${escapeHtml(d.eventTitle)}</strong> :</p>
    <ul style="color:#333;padding-left:1.25em">
      ${dates.map((x) => `<li style="margin:0.4em 0">${escapeHtml(line(x))}</li>`).join("")}
    </ul>
    ${url ? `<p style="margin-top:1.25em">${btn(url, "Voir mes dates")}</p>` : ""}
    ${calendar ? `<p style="color:#555;margin-top:1.25em">${escapeHtml(calendar)}</p>` : ""}
    ${reminder ? `<p style="color:#555;margin-top:1.25em">${escapeHtml(reminder)}</p>` : ""}
    <p style="color:#555;margin-top:1.25em">${escapeHtml(stop)}</p>
  `, `${title} : ${n} ${n === 1 ? "nouvelle date" : "nouvelles dates"}.`)

  return { subject, html, text }
}

/** Where the email's button lands: the personal page, the series panel of that registration open. */
export function seriesConfirmUrl(orgSlug: string | undefined, editToken: string, registrationId: string): string {
  return `${myPageUrl(orgSlug, editToken)}?serie=${encodeURIComponent(registrationId)}`
}

// An email may be read long after it is sent: its end day always carries the year.
const EPOCH = new Date(0)

type ConfirmItem = {
  registrationId: string; editToken: string; pattern: SeriesPattern
  roleName: string; startTime: string; endTime: string; until: string
}

/**
 * « Venir chaque mardi » ticked on the form without proof of the address (#1921): nothing is
 * stored; this asks the owner of the address to confirm from their page. One button per ticked
 * slot, its text unique (the slot in it), the address under it for clients that drop the styling.
 */
export function renderSeriesConfirm(p: NotificationPayload): RenderedEmail {
  const d = p.data as { volunteerName: string; eventTitle: string; orgSlug?: string; items: ConfirmItem[] }
  const firstName = String(d.volunteerName ?? "").split(" ")[0]
  const items = d.items ?? []
  const several = items.length > 1
  const first = items[0]
  const action = first ? seriesActionLabel(first.pattern).toLowerCase() : "venir régulièrement"
  const subject = `Confirme : ${several ? "venir régulièrement" : action} — ${d.eventTitle}`
  const slot = (x: ConfirmItem) => {
    const rhythm = seriesRhythm(x.pattern)
    return `${rhythm[0].toUpperCase()}${rhythm.slice(1)} de ${x.startTime} à ${x.endTime} (${x.roleName}), jusqu'au ${seriesUntil(x.until, EPOCH)}.`
  }
  const label = (x: ConfirmItem) => `Confirmer : ${seriesActionLabel(x.pattern).toLowerCase()}${several ? seriesSlotHint(x) : ""}`
  const intro = several
    ? `En t'inscrivant pour ${d.eventTitle}, tu as demandé à revenir régulièrement.`
    : `En t'inscrivant pour ${d.eventTitle}, tu as demandé à ${first ? seriesActionLabel(first.pattern).toLowerCase() : "revenir régulièrement"}.`
  const note = several
    ? "Pour l'instant, seules les dates choisies sur le formulaire sont retenues. Chaque bouton ouvre ta page : vérifie les dates, puis confirme."
    : "Pour l'instant, seule la date choisie sur le formulaire est retenue. Le bouton ouvre ta page : vérifie les dates, puis confirme."
  const ignore = "Ce n'est pas toi, ou tu as changé d'avis ? Ignore cet email : rien d'autre ne sera réservé."

  const text = [
    `Bonjour ${firstName},`,
    ``,
    intro,
    ``,
    ...items.flatMap((x) => [
      slot(x),
      `${label(x)} :`,
      seriesConfirmUrl(d.orgSlug, x.editToken, x.registrationId),
      ``,
    ]),
    note,
    ``,
    ignore,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">Bonjour ${escapeHtml(firstName)},</h2>
    <p style="color:#333">${escapeHtml(intro)}</p>
    ${items.map((x) => {
      const url = seriesConfirmUrl(d.orgSlug, x.editToken, x.registrationId)
      return `<div style="margin:1.25em 0">
      <p style="color:#333;margin:0 0 0.75em">${escapeHtml(slot(x))}</p>
      <p style="margin:0">${btn(url, escapeHtml(label(x)))}</p>
      <p style="color:#555;font-size:12px;margin:0.5em 0 0;word-break:break-all"><a href="${escapeHtml(url)}" style="color:#1d4ed8;text-decoration:underline">${escapeHtml(url)}</a></p>
    </div>`
    }).join("")}
    <p style="color:#555">${escapeHtml(note)}</p>
    <p style="color:#555">${escapeHtml(ignore)}</p>
  `, `${intro} Confirme depuis ta page.`)

  return { subject, html, text }
}

/**
 * The monthly digest of a person's series for one event (#1933): « Tes créneaux de janvier ».
 * One block per series, its dates in order: held ones with their state, then the ones still to
 * open, which are said to be added later, never presented as places.
 */
export function renderSeriesDigest(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string; eventTitle: string; month: string; sections: DigestSection[]; orgSlug?: string; editToken?: string | null
  }
  const firstName = String(d.volunteerName ?? "").split(" ")[0]
  const monthName = digestMonthName(d.month)
  const sections = d.sections ?? []
  const count = sections.reduce((n, s) => n + s.lines.length, 0)
  const subject = `Tes créneaux de ${monthName} — ${d.eventTitle}`
  const url = d.editToken ? myPageUrl(d.orgSlug, d.editToken) : null
  const intro = `Voici tes dates de ${monthName} pour ${d.eventTitle} (${count} ${count === 1 ? "date" : "dates"}).`
  const line = (l: DigestLine) => `${seriesDay(l.day)}${l.hours ? ` (${l.hours})` : ""} : ${digestStateText(l.state)}`
  const after = "Tu reçois ce récapitulatif chaque mois au lieu d'un rappel avant chaque date. Si une date change ou est annulée, tu reçois un email à part. Tu peux changer ce choix sur ta page."

  const text = [
    `Bonjour ${firstName},`,
    ``,
    intro,
    ``,
    ...sections.flatMap((s) => [`${s.title} (${s.hours}) :`, ...s.lines.map((l) => `- ${line(l)}`), ``]),
    ...(url ? [`Voir mes dates :`, url, ``] : []),
    after,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">Bonjour ${escapeHtml(firstName)},</h2>
    <p style="color:#333">${escapeHtml(intro)}</p>
    ${sections.map((s) => `
    <p style="color:#333;margin:1.25em 0 0.25em"><strong>${escapeHtml(s.title)}</strong> (${escapeHtml(s.hours)})</p>
    <ul style="color:#333;padding-left:1.25em;margin-top:0.25em">
      ${s.lines.map((l) => `<li style="margin:0.4em 0">${escapeHtml(line(l))}</li>`).join("")}
    </ul>`).join("")}
    ${url ? `<p style="margin-top:1.25em">${btn(url, "Voir mes dates")}</p>` : ""}
    <p style="color:#555;margin-top:1.25em">${escapeHtml(after)}</p>
  `, `${intro}`)

  return { subject, html, text }
}
