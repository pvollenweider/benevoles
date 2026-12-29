// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Shift swaps between volunteers (#1174): the swap is done (« Tu cèdes … / Tu reçois … »), or a
 * request ended without a swap. Sent through the outbox once the change is committed, to each
 * person with their own personal link; never an action link (those are single-use and POST-only,
 * on the personal page). Never names the other person nor their plan. The organisers' email about a
 * swap to approve is in shift-swap-approval.ts.
 */

import type { NotificationPayload } from "../types"
import { myPageUrl, btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts, type Said } from "./texts"

export type SwapShiftPart = { roleName: string; label?: string | null; date: string; startTime: string; endTime: string; locationDetails?: string | null; instructions?: string | null }

type Texts = ReturnType<typeof emailTexts>

/** One shift: when, poste, then place and instructions when the shift has them. */
function shiftLines({ shift, shiftInfo, own }: Texts, s: SwapShiftPart): Said[] {
  const detail = (label: string, value: string | null | undefined): Said[] => {
    const text = value?.trim()
    return text ? [{ text: `${label}${shiftInfo.colon}${text}`, html: `${label}${shiftInfo.colon}${own(text).html}` }] : []
  }
  return [shift(s), ...detail(shiftInfo.place, s.locationDetails), ...detail(shiftInfo.instructions, s.instructions)]
}

/** A shift under its title (« Tu reçois : »). */
function shiftBlock(texts: Texts, key: "receive" | "give" | "keep", s: SwapShiftPart): { text: string[]; html: string } {
  const title = texts.say(`volunteerEmails.swap.${key}`)
  const lines = shiftLines(texts, s)
  return {
    text: [title.text, ...lines.map((l) => `- ${l.text}`)],
    html: `<p style="margin:1em 0 0.25em;color:#333"><strong>${title.html}</strong></p>
    <ul style="color:#333;padding-left:1.25em;margin:0 0 0.5em"><li>${lines.map((l) => l.html).join("<br>")}</li></ul>`,
  }
}

// ── Échange effectué ─────────────────────────────────────────────────────────

export function renderShiftSwapApplied(p: NotificationPayload): RenderedEmail {
  const d = p.data as { volunteerName: string; eventTitle: string; orgSlug?: string; gave: SwapShiftPart; received: SwapShiftPart; editToken: string }
  const texts = emailTexts(p)
  const { locale, say, own, shift } = texts
  const event = { eventTitle: own(d.eventTitle) }
  const linkUrl = myPageUrl(d.orgSlug, d.editToken)
  const hello = say("emails.helloComma", { firstName: d.volunteerName.split(" ")[0] })
  const lead = say("volunteerEmails.swap.done.lead", event)
  const received = shiftBlock(texts, "receive", d.received)
  const gave = shiftBlock(texts, "give", d.gave)
  const text = [hello.text, ``, lead.text, ``, ...received.text, ``, ...gave.text, ``, say("volunteerEmails.swap.link").text, linkUrl].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${hello.html}</h2>
    <p style="color:#555">${lead.html}</p>
    ${received.html}
    ${gave.html}
    <p style="margin-top:1.5em">${btn(linkUrl, say("volunteerEmails.swap.button").html)}</p>
  `, say("volunteerEmails.swap.done.preheader", { shift: shift(d.received) }).text, locale)
  return { subject: say("volunteerEmails.swap.done.subject", event).text, html, text }
}

// ── Échange qui n'a pas eu lieu ─────────────────────────────────────────────

type EndedOutcome = "expired" | "impossible" | "refused" | "cancelled" | "withdrawn" | "declined"

/** What happened, in one sentence, for each way a request ends without a swap. */
function endedSentence({ say, own }: Texts, outcome: EndedOutcome, reason: string | null | undefined, team: Said): Said {
  if (outcome === "impossible" && reason) return say("volunteerEmails.swap.ended.impossibleWhy", { reason: own(reason.replace(/\.$/, "").replace(/^./, (c) => c.toLowerCase())) })
  return say(`volunteerEmails.swap.ended.${outcome}`, { team })
}

export function renderShiftSwapEnded(p: NotificationPayload): RenderedEmail {
  const d = p.data as { volunteerName: string; eventTitle: string; orgSlug?: string; organizationName?: string; outcome: EndedOutcome; reason?: string | null; kept: SwapShiftPart; editToken: string }
  const texts = emailTexts(p)
  const { locale, say, own } = texts
  const event = { eventTitle: own(d.eventTitle) }
  const linkUrl = myPageUrl(d.orgSlug, d.editToken)
  const hello = say("emails.helloComma", { firstName: d.volunteerName.split(" ")[0] })
  const what = endedSentence(texts, d.outcome, d.reason, texts.team(d.organizationName))
  const lead = say("volunteerEmails.swap.ended.lead", { ...event, what })
  const kept = shiftBlock(texts, "keep", d.kept)
  const text = [hello.text, ``, lead.text, ``, ...kept.text, ``, say("volunteerEmails.swap.link").text, linkUrl].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${hello.html}</h2>
    <p style="color:#555">${lead.html}</p>
    ${kept.html}
    <p style="margin-top:1.5em">${btn(linkUrl, say("volunteerEmails.swap.button").html)}</p>
  `, say("volunteerEmails.swap.ended.preheader", { what }).text, locale)
  return { subject: say("volunteerEmails.swap.ended.subject", event).text, html, text }
}

// ── Proposition reçue ────────────────────────────────────────────────────────

/**
 * To the person who published the request: « Jean D. » offers a swap. Only a link to the personal
 * page, where accepting or refusing is a POST bound to this offer (never an action by the link).
 */
export function renderShiftSwapOffered(p: NotificationPayload): RenderedEmail {
  const d = p.data as { volunteerName: string; eventTitle: string; orgSlug?: string; otherName: string | null; gives: SwapShiftPart; receives: SwapShiftPart; deadline: string; editToken: string }
  const texts = emailTexts(p)
  const { locale, say, own } = texts
  const event = { eventTitle: own(d.eventTitle) }
  const linkUrl = `${myPageUrl(d.orgSlug, d.editToken)}#echanges`
  const who = d.otherName?.trim()
  const hello = say("emails.helloComma", { firstName: d.volunteerName.split(" ")[0] })
  const lead = who ? say("volunteerEmails.swap.offer.lead", { ...event, who }) : say("volunteerEmails.swap.offer.leadUnknown", event)
  const answer = say("volunteerEmails.swap.offer.answer", { deadline: d.deadline })
  const gives = shiftBlock(texts, "give", d.gives)
  const receives = shiftBlock(texts, "receive", d.receives)
  const text = [hello.text, ``, lead.text, ``, ...gives.text, ``, ...receives.text, ``, answer.text, linkUrl].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${hello.html}</h2>
    <p style="color:#555">${lead.html}</p>
    ${gives.html}
    ${receives.html}
    <p style="color:#555">${answer.html}</p>
    <p style="margin-top:1.5em">${btn(linkUrl, say("volunteerEmails.swap.offer.button").html)}</p>
  `, lead.text, locale)
  return { subject: say("volunteerEmails.swap.offer.subject", event).text, html, text }
}
