// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { escapeHtml } from "@/lib/html-escape"
import { absenceDayWithYear } from "../../volunteer-absence-copy"
import { BASE_URL, btn, myPageUrl, wrap, type RenderedEmail } from "./shared"
import { emailTexts, type Said } from "./texts"
import { compareCodeUnits } from "@/lib/sort-order"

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

type Texts = ReturnType<typeof emailTexts>

/** What every sentence here says of the slot. */
const slotOf = (d: { roleName: string; startTime: string; endTime: string; eventTitle: string }, own: Texts["own"]) =>
  ({ role: own(d.roleName), hours: `${clockTime(d.startTime)}–${clockTime(d.endTime)}`, eventTitle: own(d.eventTitle) })

function dayList(days: string[], say: Texts["say"], title: "seriesEmails.handover.dates" | "seriesEmails.handover.offer.dates" = "seriesEmails.handover.dates"): { title: Said; items: Said[] } {
  const sorted = [...days].sort(compareCodeUnits)
  const items = sorted.slice(0, LISTED).map((day) => absenceDayWithYear(day)).map((day) => ({ text: day, html: escapeHtml(day) }))
  if (sorted.length > LISTED) items.push(say("seriesEmails.handover.more", { count: sorted.length - LISTED }))
  return { title: say(title, { count: days.length }), items }
}

/**
 * The person a volunteer names to take over their series (#1923, lot 5d). Addressed to whoever
 * holds the address, member or not: it says nothing of the organisation's records, only who asks
 * and what. Nothing happens unless they open the link and accept.
 */
export function renderSeriesHandoverOffer(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverOfferData
  const { locale, say, own } = emailTexts(p)
  const values = { ...slotOf(d, own), holder: d.holderName, organizationName: d.organizationName }
  const hello = say("seriesEmails.hello")
  const lead = say("seriesEmails.handover.offer.lead", values)
  const list = dayList(d.days ?? [], say, "seriesEmails.handover.offer.dates")
  const how = say("seriesEmails.handover.offer.how")
  const expiry = say("seriesEmails.handover.offer.expiry", { day: absenceDayWithYear(d.expiresDay) })
  const notYou = say("seriesEmails.handover.offer.ignore")

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    list.title.text,
    ...list.items.map((s) => `- ${s.text}`),
    ``,
    how.text,
    ``,
    say("seriesEmails.handover.offer.buttonLink").text,
    d.url,
    expiry.text,
    ``,
    notYou.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p style="color:#333">${lead.html}</p>
    <p style="color:#555">${list.title.html}</p>
    <ul style="color:#333;padding-left:1.25em">${list.items.map((s) => `<li style="margin:0.4em 0">${s.html}</li>`).join("")}</ul>
    <p style="color:#333">${how.html}</p>
    <p style="margin-top:1.5em">${btn(d.url, say("seriesEmails.handover.offer.button").html)}</p>
    <p style="color:#555">${expiry.html}</p>
    <p style="color:#555;margin-top:1.25em">${notYou.html}</p>
  `, lead.text, locale)

  return { subject: say("seriesEmails.handover.offer.subject", values).text, html, text }
}

// ── Outcomes (#1923, lot 5d-3) ──────────────────────────────────────────────

/** Who an outcome email is for: the person taking over, or the volunteer who held the series. */
export type HandoverAudience = "recipient" | "holder"

type HandoverOutcomeBase = {
  audience: HandoverAudience
  /** Full name of the holder, and of the person once they have a record; empty when unknown. */
  holderName: string
  recipientName: string
  eventTitle: string
  organizationName: string
  roleName: string
  startTime: string
  endTime: string
  /** The dates concerned, "YYYY-MM-DD". */
  days: string[]
  /** The addressee's personal page, when they have one to open; never promised while pending. */
  orgSlug?: string
  editToken?: string | null
}

export type SeriesHandoverDoneData = HandoverOutcomeBase & {
  /** The holder's dates that stay theirs (past the cancellation deadline). */
  kept: string[]
}
export type SeriesHandoverPendingData = HandoverOutcomeBase
export type HandoverEndOutcome = "withdrawn" | "refused" | "expired" | "approval_expired" | "declined" | "impossible"
export type SeriesHandoverEndedData = HandoverOutcomeBase & { outcome: HandoverEndOutcome; reason: string | null }
export type SeriesHandoverApprovalData = {
  eventId: string
  eventTitle: string
  holderName: string
  recipientName: string
  roleName: string
  startTime: string
  endTime: string
  days: string[]
}

type OutcomeEmail = { subject: Said; greeting: Said; paragraphs: Said[]; list?: { title: Said; items: Said[] }; after?: Said[]; link?: { url: string; label: Said; labelText: Said } }

/** One email: a greeting, paragraphs, an optional list and an optional button. */
function outcomeEmail(locale: string, o: OutcomeEmail): RenderedEmail {
  const text = [
    o.greeting.text, ``,
    ...o.paragraphs.flatMap((p) => [p.text, ``]),
    ...(o.list && o.list.items.length > 0 ? [o.list.title.text, ...o.list.items.map((i) => `- ${i.text}`), ``] : []),
    ...(o.after ?? []).flatMap((p) => [p.text, ``]),
    ...(o.link ? [o.link.labelText.text, o.link.url] : []),
  ].join("\n").trimEnd()
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${o.greeting.html}</h2>
    ${o.paragraphs.map((p) => `<p style="color:#333">${p.html}</p>`).join("")}
    ${o.list && o.list.items.length > 0 ? `<p style="color:#555">${o.list.title.html}</p><ul style="color:#333;padding-left:1.25em">${o.list.items.map((i) => `<li style="margin:0.4em 0">${i.html}</li>`).join("")}</ul>` : ""}
    ${(o.after ?? []).map((p) => `<p style="color:#555">${p.html}</p>`).join("")}
    ${o.link ? `<p style="margin-top:1.5em">${btn(o.link.url, o.link.label.html)}</p>` : ""}
  `, o.paragraphs[0].text, locale)
  return { subject: o.subject.text, html, text }
}

/** What the three outcome emails share: the catalogue, the values of their sentences, the greeting and the link. */
function outcomeTexts(p: NotificationPayload, d: HandoverOutcomeBase) {
  const texts = emailTexts(p)
  const { say, own, team } = texts
  const name = (d.audience === "recipient" ? d.recipientName : d.holderName).trim()
  return {
    ...texts,
    values: {
      ...slotOf(d, own), holder: d.holderName, recipient: d.recipientName.trim() || say("seriesEmails.handover.someone"),
      organizationName: d.organizationName, team: team(d.organizationName),
    },
    greeting: name ? say("emails.bonjour", { firstName: name.split(/\s+/)[0] }) : say("seriesEmails.hello"),
    link: d.editToken ? { url: myPageUrl(d.orgSlug, d.editToken), label: say("emails.mySignups"), labelText: say("seriesEmails.mySignupsLink") } : undefined,
  }
}

/** The handover is done: the person has the dates, the holder no longer has them. */
export function renderSeriesHandoverDone(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverDoneData
  const { locale, say, values, greeting, link } = outcomeTexts(p, d)
  const list = dayList(d.days, say)
  if (d.audience === "recipient") {
    return outcomeEmail(locale, {
      subject: say("seriesEmails.handover.done.recipientSubject", values),
      greeting,
      paragraphs: [say("seriesEmails.handover.done.recipientLead", values)],
      list,
      after: [say("seriesEmails.handover.done.recipientAfter")],
      link,
    })
  }
  const kept = dayList(d.kept, say).items
  return outcomeEmail(locale, {
    subject: say("seriesEmails.handover.done.holderSubject", values),
    greeting,
    paragraphs: [say("seriesEmails.handover.done.holderLead", values)],
    list,
    after: kept.length > 0 ? [say("seriesEmails.handover.done.holderKept", { days: { text: kept.map((k) => k.text).join(", "), html: kept.map((k) => k.html).join(", ") } })] : [],
    link,
  })
}

/** Accepted by the person; an organiser decides. Nothing changes meanwhile. */
export function renderSeriesHandoverPending(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverPendingData
  const { locale, say, values, greeting, link } = outcomeTexts(p, d)
  return outcomeEmail(locale, {
    subject: say("seriesEmails.handover.pending.subject", values),
    greeting,
    paragraphs: [say(`seriesEmails.handover.pending.${d.audience}Lead`, values), say(`seriesEmails.handover.pending.${d.audience}Wait`, values)],
    list: dayList(d.days, say),
    after: [say("seriesEmails.handover.pending.after")],
    // The person has no page to open before the approval.
    link: d.audience === "holder" ? link : undefined,
  })
}

/** A proposal that ends without a handover, told to whoever did not end it. */
export function renderSeriesHandoverEnded(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverEndedData
  const { locale, say, own, values, greeting, link } = outcomeTexts(p, d)
  const outcome = say(`seriesEmails.handover.ended.${d.audience}.${d.outcome}`, values)
  const lead = say("seriesEmails.handover.ended.lead", { outcome, now: say(`seriesEmails.handover.ended.${d.audience}Now`, values) })
  // The reason is a sentence of the server, or an organiser's.
  const reason = d.reason?.trim() ? [own(d.reason.trim())] : []
  return outcomeEmail(locale, {
    subject: say("seriesEmails.handover.ended.subject", values),
    greeting,
    paragraphs: [lead, ...reason, ...(d.audience === "holder" ? [say("seriesEmails.handover.ended.holderAfter")] : [])],
    link: d.audience === "holder" ? link : undefined,
  })
}

/** To each organiser: a handover accepted by the person waits for approval. */
export function renderSeriesHandoverApprovalNeeded(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverApprovalData
  const { locale, say, own } = emailTexts(p)
  const values = { ...slotOf(d, own), holder: d.holderName, recipient: d.recipientName }
  return outcomeEmail(locale, {
    subject: say("seriesEmails.handover.approval.subject", values),
    greeting: say("seriesEmails.hello"),
    paragraphs: [say("seriesEmails.handover.approval.lead", values), say("seriesEmails.handover.approval.wait")],
    list: dayList(d.days, say),
    link: {
      url: `${BASE_URL}/admin/events/${encodeURIComponent(d.eventId)}/registrations#passations`,
      label: say("seriesEmails.handover.approval.button"), labelText: say("seriesEmails.handover.approval.buttonLink"),
    },
  })
}
