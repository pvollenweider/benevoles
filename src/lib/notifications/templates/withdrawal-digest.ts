// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { digestItems } from "../digest-items"
import { renderWithdrawalAdminNotice } from "./administration"
import { renderSectorLeaderWithdrawal } from "./sector-leaders"
import { btn, wrap, adminFindReplacementUrl, adminRecentCancellationsUrl, adminStaffingUrl, leaderPageUrl, type RenderedEmail } from "./shared"
import { organiserSay, shiftNameIn, whenIn, type OrganiserSay } from "./organiser-words"
import { emailTexts } from "./texts"

/**
 * Withdrawal emails grouped per event and recipient (#869): one withdrawal reads as before; several
 * are listed in one email, each with its shift, what is missing and its message, and a
 * « Trouver un remplaçant » link for each shift left with an empty place and nobody waiting.
 */
type Withdrawal = {
  volunteerName: string
  shiftId: string
  shiftLabel: string
  roleName: string
  shiftDate: string
  startTime: string
  endTime: string
  placesMissing: number
  waitlistTookSpot: boolean
  message?: string | null
}

const whenOf = (say: OrganiserSay, w: Withdrawal) => whenIn(say, w.shiftDate, w)
const spotOf = (say: OrganiserSay, w: Withdrawal) =>
  w.waitlistTookSpot ? say("withdrawals.taken") : w.placesMissing > 0 ? say("withdrawals.missing", { count: w.placesMissing }) : say("withdrawals.full")

/** What the person wrote, under their line of the email. */
const messageHtml = (say: OrganiserSay, message: string) => `<br><span style="color:#444;white-space:pre-wrap">${say("withdrawal.quote", { message }).html}</span>`

/** The items with only the latest state per shift for the « missing » count: the email reads oldest first. */
function itemsOf(p: NotificationPayload): { base: Record<string, unknown>; items: Withdrawal[] } {
  const data = p.data as Record<string, unknown>
  return { base: data, items: digestItems<Withdrawal>(data) }
}

export function renderWithdrawalAdminDigest(p: NotificationPayload): RenderedEmail {
  const { base, items } = itemsOf(p)
  if (items.length <= 1) return renderWithdrawalAdminNotice({ ...p, data: { ...base, ...items[0] } })
  const eventId = String(base.eventId)
  const eventTitle = String(base.eventTitle)
  // One link per shift still missing someone, after the latest withdrawal on it.
  const latest = new Map(items.map((w) => [w.shiftId, w]))
  const toFill = [...latest.values()].filter((w) => !w.waitlistTookSpot && w.placesMissing > 0)
  const texts = emailTexts(p)
  const say = organiserSay(texts)
  const values = { count: items.length, event: eventTitle }
  const intro = say("withdrawals.intro", values)
  const shift = (w: Withdrawal) => ({ shift: shiftNameIn(say, w.roleName, w.shiftLabel), when: whenOf(say, w) })
  const lines = items.map((w) => ({ w, line: say("withdrawals.line", { name: w.volunteerName, ...shift(w), spot: spotOf(say, w) }) }))

  const text = [
    intro.text,
    ``,
    ...lines.flatMap(({ w, line }) => [`- ${line.text}`, ...(w.message ? [`  ${say("withdrawals.message", { message: w.message }).text}`] : [])]),
    ...(toFill.length > 0 ? [``, say("withdrawals.toFillText").text, ...toFill.map((w) => `- ${say("withdrawals.shiftUrl", { ...shift(w), url: adminFindReplacementUrl(eventId, w.shiftId) }).text}`)] : []),
    ``,
    say("withdrawal.staffingText").text,
    adminStaffingUrl(eventId),
    ``,
    say("withdrawals.restoreText").text,
    adminRecentCancellationsUrl(eventId),
  ].join("\n")

  const restore = (label: string) => `<a href="${adminRecentCancellationsUrl(eventId)}" style="color:#1d4ed8;text-decoration:underline">${label}</a>`
  const html = wrap(`
    <p>${intro.html}</p>
    <ul style="color:#333;padding-left:1.25em">
      ${lines.map(({ w, line }) => `<li style="margin:0.4em 0">${line.html}${w.message ? messageHtml(say, w.message) : ""}</li>`).join("")}
    </ul>
    ${toFill.length > 0 ? `<p style="color:#555;margin-top:1.25em">${say("withdrawals.toFill").html}</p><ul style="padding-left:1.25em">${toFill.map((w) => `<li style="margin:0.4em 0"><a href="${adminFindReplacementUrl(eventId, w.shiftId)}" style="color:#1d4ed8;font-weight:600">${say("withdrawals.shift", shift(w)).html}</a></li>`).join("")}</ul>` : ""}
    <p style="margin-top:1.25em">${btn(adminStaffingUrl(eventId), say("withdrawal.staffing").html)}</p>
    <p style="color:#555;margin-top:1.5em">${say("withdrawals.restore", {}, { link: restore }).html}</p>
  `, say("withdrawals.preview", values).text, texts.locale)

  return { subject: say("withdrawals.subject", values).text, html, text }
}

export function renderSectorLeaderWithdrawalDigest(p: NotificationPayload): RenderedEmail {
  const { base, items } = itemsOf(p)
  if (items.length <= 1) return renderSectorLeaderWithdrawal({ ...p, data: { ...base, ...items[0] } })
  const eventTitle = String(base.eventTitle)
  const leaderUrl = leaderPageUrl(String(base.orgSlug), String(base.token))
  const texts = emailTexts(p)
  const say = organiserSay(texts)
  const sayLeader = texts.of("leaderEmails")
  const values = { count: items.length, event: eventTitle }
  const hello = texts.say("emails.bonjour", { firstName: String(base.leaderName ?? "").split(" ")[0] })
  const intro = sayLeader("withdrawals.intro", values)
  const lines = items.map((w) => ({ w, line: sayLeader("withdrawals.line", { name: w.volunteerName, shift: w.shiftLabel, when: whenOf(say, w), spot: spotOf(say, w) }) }))

  const text = [
    hello.text,
    ``,
    intro.text,
    ``,
    ...lines.flatMap(({ w, line }) => [`- ${line.text}`, ...(w.message ? [`  ${say("withdrawals.message", { message: w.message }).text}`] : [])]),
    ``,
    sayLeader("seeListText").text,
    leaderUrl,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p style="color:#555">${intro.html}</p>
    <ul style="color:#333;padding-left:1.25em">
      ${lines.map(({ w, line }) => `<li style="margin:0.4em 0">${line.html}${w.message ? messageHtml(say, w.message) : ""}</li>`).join("")}
    </ul>
    <p style="margin-top:1.25em">${btn(leaderUrl, sayLeader("seeList").html)}</p>
  `, say("withdrawals.preview", values).text, texts.locale)

  return { subject: say("withdrawals.subject", values).text, html, text }
}
