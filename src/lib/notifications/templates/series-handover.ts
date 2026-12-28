// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { clockTime } from "../../gantt-utils"
import { escapeHtml } from "@/lib/html-escape"
import { absenceDayWithYear } from "../../volunteer-absence-copy"
import { BASE_URL, ORG_LINK_BUTTON_LABEL, btn, myPageUrl, wrap, teamName, type RenderedEmail } from "./shared"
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

/**
 * The person a volunteer names to take over their series (#1923, lot 5d). Addressed to whoever
 * holds the address, member or not: it says nothing of the organisation's records, only who asks
 * and what. Nothing happens unless they open the link and accept.
 */
export function renderSeriesHandoverOffer(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverOfferData
  const days = [...(d.days ?? [])].sort(compareCodeUnits)
  const hours = `${clockTime(d.startTime)}–${clockTime(d.endTime)}`
  const subject = `${d.holderName} te propose de reprendre son créneau : ${d.eventTitle}`
  const lead = `${d.holderName} est inscrit·e à toutes les dates du créneau ${d.roleName} (${hours}) de ${d.eventTitle}, chez ${d.organizationName}, et te propose de le reprendre.`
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

const hoursOf = (d: { startTime: string; endTime: string }) => `${clockTime(d.startTime)}–${clockTime(d.endTime)}`
const slot = (d: { roleName: string; startTime: string; endTime: string }) => `${d.roleName} (${hoursOf(d)})`

function dayList(days: string[]): { title: (n: number) => string; items: string[] } {
  const sorted = [...days].sort(compareCodeUnits)
  const items = sorted.slice(0, LISTED).map((day) => absenceDayWithYear(day))
  if (sorted.length > LISTED) items.push(`et ${sorted.length - LISTED} autre${sorted.length - LISTED > 1 ? "s" : ""}`)
  return { title: (n) => (n === 1 ? "La date :" : `Les ${n} dates :`), items }
}

/** One email: a greeting, paragraphs, an optional list and an optional button. */
function outcomeEmail(o: { subject: string; greeting: string; paragraphs: string[]; list?: { title: string; items: string[] }; after?: string[]; link?: { url: string; label: string } }): RenderedEmail {
  const text = [
    o.greeting, ``,
    ...o.paragraphs.flatMap((p) => [p, ``]),
    ...(o.list && o.list.items.length > 0 ? [o.list.title, ...o.list.items.map((i) => `- ${i}`), ``] : []),
    ...(o.after ?? []).flatMap((p) => [p, ``]),
    ...(o.link ? [`${o.link.label} :`, o.link.url] : []),
  ].join("\n").trimEnd()
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${escapeHtml(o.greeting)}</h2>
    ${o.paragraphs.map((p) => `<p style="color:#333">${escapeHtml(p)}</p>`).join("")}
    ${o.list && o.list.items.length > 0 ? `<p style="color:#555">${escapeHtml(o.list.title)}</p><ul style="color:#333;padding-left:1.25em">${o.list.items.map((i) => `<li style="margin:0.4em 0">${escapeHtml(i)}</li>`).join("")}</ul>` : ""}
    ${(o.after ?? []).map((p) => `<p style="color:#555">${escapeHtml(p)}</p>`).join("")}
    ${o.link ? `<p style="margin-top:1.5em">${btn(o.link.url, o.link.label)}</p>` : ""}
  `, o.paragraphs[0])
  return { subject: o.subject, html, text }
}

const greet = (name: string) => (name.trim() ? `Bonjour ${name.trim().split(/\s+/)[0]},` : "Bonjour,")
const personal = (d: HandoverOutcomeBase) => (d.editToken ? { url: myPageUrl(d.orgSlug, d.editToken), label: ORG_LINK_BUTTON_LABEL } : undefined)
const someone = (name: string) => name.trim() || "La personne que tu as proposée"

/** The handover is done: the person has the dates, the holder no longer has them. */
export function renderSeriesHandoverDone(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverDoneData
  const list = dayList(d.days)
  if (d.audience === "recipient") {
    return outcomeEmail({
      subject: `Tu as repris le créneau ${d.roleName} : ${d.eventTitle}`,
      greeting: greet(d.recipientName),
      paragraphs: [`C'est fait : tu es inscrit·e à toutes les dates du créneau ${slot(d)} de ${d.eventTitle}, chez ${d.organizationName}, à la place de ${d.holderName}.`],
      list: { title: list.title(d.days.length), items: list.items },
      after: ["Les dates suivantes s'ajouteront comme pour toute inscription à toutes les dates. Ta page personnelle montre tes créneaux et permet d'en annuler un."],
      link: personal(d),
    })
  }
  const kept = dayList(d.kept)
  return outcomeEmail({
    subject: `${someone(d.recipientName)} a repris ton créneau : ${d.eventTitle}`,
    greeting: greet(d.holderName),
    paragraphs: [`${someone(d.recipientName)} a accepté de reprendre ton créneau ${slot(d)} de ${d.eventTitle}. Tu n'es plus inscrit·e à ces dates, et ton inscription à toutes les dates s'arrête.`],
    list: { title: list.title(d.days.length), items: list.items },
    after: d.kept.length > 0 ? [`Trop proches pour être annulées, ces dates restent à toi : ${kept.items.join(", ")}.`] : [],
    link: personal(d),
  })
}

/** Accepted by the person; an organiser decides. Nothing changes meanwhile. */
export function renderSeriesHandoverPending(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverPendingData
  const list = dayList(d.days)
  const wait = `La passation doit encore être validée par ${teamName(d)}. D'ici là, rien ne change : ${d.audience === "recipient" ? `les dates restent à ${d.holderName}` : "tu restes inscrit·e à ces dates"}.`
  if (d.audience === "recipient") {
    return outcomeEmail({
      subject: `Passation en attente de validation : ${d.eventTitle}`,
      greeting: greet(d.recipientName),
      paragraphs: [`Tu as accepté de reprendre le créneau ${slot(d)} de ${d.eventTitle}, chez ${d.organizationName}, à la place de ${d.holderName}.`, wait],
      list: { title: list.title(d.days.length), items: list.items },
      after: ["Tu recevras un email dès que la décision sera prise."],
    })
  }
  return outcomeEmail({
    subject: `Passation en attente de validation : ${d.eventTitle}`,
    greeting: greet(d.holderName),
    paragraphs: [`${someone(d.recipientName)} a accepté de reprendre ton créneau ${slot(d)} de ${d.eventTitle}.`, wait],
    list: { title: list.title(d.days.length), items: list.items },
    after: ["Tu recevras un email dès que la décision sera prise."],
    link: personal(d),
  })
}

const ENDED_FOR_HOLDER: Record<HandoverEndOutcome, (who: string, team: string) => string> = {
  withdrawn: () => "Tu as retiré ta proposition.",
  refused: (who) => `${who} a refusé de reprendre ton créneau.`,
  expired: (who) => `${who} n'a pas répondu à temps.`,
  approval_expired: () => "La passation n'a pas été validée à temps : elle n'a pas eu lieu.",
  declined: (_who, team) => `La passation n'a pas été validée par ${team}.`,
  impossible: () => "La passation n'a pas pu se faire.",
}
const ENDED_FOR_RECIPIENT: Record<HandoverEndOutcome, (holder: string, team: string) => string> = {
  withdrawn: (holder) => `${holder} a retiré sa proposition : le lien reçu ne fonctionne plus.`,
  refused: () => "Tu as refusé la proposition.",
  expired: () => "Le délai pour répondre est passé.",
  approval_expired: () => "La passation n'a pas été validée à temps : elle n'a pas eu lieu.",
  declined: (_who, team) => `La passation n'a pas été validée par ${team}.`,
  impossible: () => "La passation n'a pas pu se faire.",
}

/** A proposal that ends without a handover, told to whoever did not end it. */
export function renderSeriesHandoverEnded(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverEndedData
  const reason = d.reason?.trim() ? [d.reason.trim()] : []
  if (d.audience === "recipient") {
    return outcomeEmail({
      subject: `Passation annulée : ${d.eventTitle}`,
      greeting: greet(d.recipientName),
      paragraphs: [`${ENDED_FOR_RECIPIENT[d.outcome](d.holderName, teamName(d))} Tu n'es pas inscrit·e au créneau ${slot(d)} de ${d.eventTitle}.`, ...reason],
    })
  }
  return outcomeEmail({
    subject: `Passation annulée : ${d.eventTitle}`,
    greeting: greet(d.holderName),
    paragraphs: [`${ENDED_FOR_HOLDER[d.outcome](someone(d.recipientName), teamName(d))} Tu restes inscrit·e à toutes les dates du créneau ${slot(d)} de ${d.eventTitle}.`, ...reason, "Pour proposer le créneau à quelqu'un d'autre, ouvre ta page personnelle."],
    link: personal(d),
  })
}

/** To each organiser: a handover accepted by the person waits for approval. */
export function renderSeriesHandoverApprovalNeeded(p: NotificationPayload): RenderedEmail {
  const d = p.data as SeriesHandoverApprovalData
  const url = `${BASE_URL}/admin/events/${encodeURIComponent(d.eventId)}/registrations#passations`
  const list = dayList(d.days)
  return outcomeEmail({
    subject: `Passation à valider : ${d.eventTitle}`,
    greeting: "Bonjour,",
    paragraphs: [
      `${d.recipientName} a accepté de reprendre le créneau ${slot(d)} de ${d.holderName}, à toutes ses dates, pour ${d.eventTitle}.`,
      "La passation attend votre validation ; rien ne change d'ici là. Toutes les règles des postes sont vérifiées à nouveau quand vous validez.",
    ],
    list: { title: list.title(d.days.length), items: list.items },
    link: { url, label: "Valider ou refuser la passation" },
  })
}
