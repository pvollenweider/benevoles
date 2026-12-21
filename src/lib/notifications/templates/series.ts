// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { escapeHtml } from "@/lib/html-escape"
import { seriesDay, seriesRecapState, seriesStopLabel, seriesTitle, type SeriesPattern } from "../../registration-series-copy"
import { btn, myPageUrl, wrap, type RenderedEmail } from "./shared"

/**
 * Recap of one scheduled pass of a series (#1921): the dates it added or could not add, oldest
 * first, and the personal page. Never for the creation pass, which the page reports itself.
 */
type RecapDate = { day: string; outcome: string; reason: string | null }

export function renderSeriesRecap(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string; eventTitle: string; pattern: SeriesPattern; roleName: string; startTime: string; endTime: string
    dates: RecapDate[]; orgSlug?: string; editToken?: string | null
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

  const text = [
    `Bonjour ${firstName},`,
    ``,
    `${n === 1 ? "Une nouvelle date de ta série" : `${n} nouvelles dates de ta série`} « ${title} » (${hours}) pour ${d.eventTitle} :`,
    ``,
    ...dates.map((x) => `- ${line(x)}`),
    ``,
    ...(url ? [`Voir mes dates :`, url, ``] : []),
    stop,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">Bonjour ${escapeHtml(firstName)},</h2>
    <p style="color:#555">${n === 1 ? "Une nouvelle date de ta série" : `${n} nouvelles dates de ta série`} <strong>« ${escapeHtml(title)} »</strong> (${escapeHtml(hours)}) pour <strong>${escapeHtml(d.eventTitle)}</strong> :</p>
    <ul style="color:#333;padding-left:1.25em">
      ${dates.map((x) => `<li style="margin:0.4em 0">${escapeHtml(line(x))}</li>`).join("")}
    </ul>
    ${url ? `<p style="margin-top:1.25em">${btn(url, "Voir mes dates")}</p>` : ""}
    <p style="color:#555;margin-top:1.25em">${escapeHtml(stop)}</p>
  `, `${title} : ${n} ${n === 1 ? "nouvelle date" : "nouvelles dates"}.`)

  return { subject, html, text }
}
