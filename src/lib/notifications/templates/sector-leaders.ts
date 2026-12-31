// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Sector leaders (#186): designation, new sign-up on their sector.
 *
 * A leader leads one poste or, since #1169, one sector (`scopeKind: "sector"`, `roleName` then
 * holds the sector's name). A poste leader's emails keep their wording of before #1169, in an event
 * with or without sectors (they already say « responsable du poste »). A sector leader's say « du
 * secteur », and a sign-up or withdrawal names the sector the poste belongs to (`sectorName`).
 */

import type { NotificationPayload } from "../types"
import { leaderPageUrl, escapeHtml, btn, wrap, type RenderedEmail } from "./shared"
import { lateLineIn, organiserSay, spotLineIn, whenIn } from "./organiser-words"
import { emailTexts } from "./texts"

// ── Responsable de secteur (#186) ────────────────────────────────────────────

export function renderSectorLeaderInvite(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    leaderName: string
    roleName: string
    eventTitle: string
    orgSlug: string
    token: string
    scopeKind?: "sector"
  }
  const { locale, say: any, of } = emailTexts(p)
  const say = of("leaderEmails")
  const scope = d.scopeKind === "sector" ? "sector" : "poste"
  const values = { role: d.roleName, event: d.eventTitle }
  const leaderUrl = leaderPageUrl(d.orgSlug, d.token)
  const hello = any("emails.bonjour", { firstName: d.leaderName.split(" ")[0] })
  const lead = say(`invite.${scope}`, values)

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    say(scope === "sector" ? "invite.linkSector" : "invite.linkPoste").text,
    leaderUrl,
    ``,
    say("invite.keep").text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p style="color:#555">${lead.html}</p>
    <p style="margin-top:1.25em">${btn(leaderUrl, say("invite.see").html)}</p>
    <p style="color:#666;font-size:0.85em;margin-top:1.5em">${say("invite.valid").html}</p>
  `, say(scope === "sector" ? "invite.previewSector" : "invite.previewPoste", values).text, locale)

  return { subject: say("invite.subject", values).text, html, text }
}

export function renderSectorLeaderNewSignup(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    leaderName: string
    roleName: string
    eventTitle: string
    volunteerName: string
    shiftLabel: string
    shiftDate: string
    startTime: string
    endTime: string
    orgSlug: string
    token: string
    sectorName?: string | null
  }
  const texts = emailTexts(p)
  const { locale } = texts
  const say = texts.of("leaderEmails")
  const sayBoth = organiserSay(texts)
  const values = { role: d.roleName, event: d.eventTitle, name: d.volunteerName, shift: d.shiftLabel, when: whenIn(sayBoth, d.shiftDate, d), sector: d.sectorName ?? "" }
  const scope = d.sectorName ? "sector" : "poste"
  const leaderUrl = leaderPageUrl(d.orgSlug, d.token)
  const hello = texts.say("emails.bonjour", { firstName: d.leaderName.split(" ")[0] })
  const lead = say(`signup.${scope}`, values)

  const text = [hello.text, ``, lead.text, ``, say("seeListText").text, leaderUrl].join("\n")

  const html = wrap(`
    <p>${lead.html}</p>
    <p style="margin-top:1.25em">${btn(leaderUrl, say("seeList").html)}</p>
  `, say("signup.preview", values).text, locale)

  return { subject: say("signup.subject", values).text, html, text }
}

// ── Désistement d'un poste dont le destinataire est responsable (#559) ──────

export function renderSectorLeaderWithdrawal(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    leaderName: string
    roleName: string
    eventTitle: string
    volunteerName: string
    shiftLabel: string
    shiftDate: string
    startTime: string
    endTime: string
    placesMissing: number
    waitlistTookSpot: boolean
    message?: string | null
    orgSlug: string
    token: string
    /** Less than 24 hours before the start (#946): sent at once, with the start in words. */
    late?: boolean
    startsAt?: string
    sectorName?: string | null
  }
  const texts = emailTexts(p)
  const { locale } = texts
  const say = texts.of("leaderEmails")
  const sayBoth = organiserSay(texts)
  const values = { role: d.roleName, event: d.eventTitle, name: d.volunteerName, shift: d.shiftLabel, when: whenIn(sayBoth, d.shiftDate, d), sector: d.sectorName ?? "" }
  const scope = d.sectorName ? "sector" : "poste"
  const leaderUrl = leaderPageUrl(d.orgSlug, d.token)
  const hello = texts.say("emails.bonjour", { firstName: d.leaderName.split(" ")[0] })
  const lateLine = d.late ? lateLineIn(sayBoth, d.startsAt) : null
  const lead = say(`withdrawal.${scope}`, values)
  // A place left empty with nobody waiting: the organisers have the « Trouver un remplaçant » page;
  // the leader, who has no admin access, is told they are on it and who to tell of a replacement.
  const replaceLine = d.late && !d.waitlistTookSpot && d.placesMissing > 0 ? say("withdrawal.replace") : null
  const spot = spotLineIn(sayBoth, d)
  const [subject, preview] = [
    sayBoth(d.late ? "withdrawal.subjectLate" : "withdrawal.subject", { event: d.roleName }),
    sayBoth(d.late ? "withdrawal.previewLate" : "withdrawal.preview", { name: d.volunteerName, shift: d.roleName }),
  ]

  const text = [
    hello.text,
    ``,
    ...(lateLine ? [lateLine.text, ``] : []),
    lead.text,
    ``,
    spot.text,
    ...(replaceLine ? [``, replaceLine.text] : []),
    ...(d.message ? [``, sayBoth("withdrawal.message").text, sayBoth("withdrawal.quote", { message: d.message }).text] : []),
    ``,
    say("seeListText").text,
    leaderUrl,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>${lateLine ? `
    <p style="color:#991b1b;font-weight:600">${lateLine.html}</p>` : ""}
    <p style="color:#555">${lead.html}</p>
    <p style="color:#555">${spot.html}</p>${replaceLine ? `
    <p style="color:#555">${replaceLine.html}</p>` : ""}
    ${d.message ? `<p style="color:#444;background:#f3f4f6;border-radius:8px;padding:10px 14px;white-space:pre-wrap">${escapeHtml(d.message)}</p>` : ""}
    <p style="margin-top:1.25em">${btn(leaderUrl, say("seeList").html)}</p>
  `, preview.text, locale)

  return { subject: subject.text, html, text }
}
