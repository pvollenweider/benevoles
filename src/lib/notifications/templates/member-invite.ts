// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** A member invited to an event. Its texts are in the catalogue (messages/<language>/invitation-emails.json). */

import { registrantWordOf } from "../../registrant-word"
import type { NotificationPayload } from "../types"
import { eventPublicUrl } from "@/lib/urls"
import { docUrl, escapeHtml, btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"
import { signUpGuide } from "@/lib/help-links"
import { eventKindOf } from "@/lib/event-kind"

export function renderMemberInvite(p: NotificationPayload): RenderedEmail {
  const {
    memberName,
    organizationName,
    registrantWord,
    eventTitle,
    eventDate,
    eventLocation,
    orgSlug,
    eventSlug,
    message,
    token,
  } = p.data as {
    memberName: string
    organizationName: string
    /** Missing in an email queued before #1919: the default word. */
    registrantWord?: string
    eventTitle: string
    eventDate: string
    eventLocation: string | null
    orgSlug: string
    eventSlug: string
    message: string | null
    token: string
  }
  // Built with URL/searchParams, not string concatenation (#558): eventPublicUrl already carries
  // a query string in local dev (`?org=`, no subdomains), and `${url}?token=` there produced a
  // second `?`, which URLSearchParams reads as part of the first param's value — the token was
  // silently never found. searchParams.set merges into whichever query string is already there.
  const inviteUrlObj = new URL(eventPublicUrl(orgSlug, eventSlug))
  inviteUrlObj.searchParams.set("token", token)
  const inviteUrl = inviteUrlObj.toString()
  // Second explicit action (#558): opens the same event page, where a confirmation step asks
  // again before anything is recorded — a mail client scanning this link never answers by itself.
  const declineUrlObj = new URL(inviteUrl)
  declineUrlObj.searchParams.set("decline", "1")
  const declineUrl = declineUrlObj.toString()
  const { locale, say, own } = emailTexts(p)
  const values = { eventTitle: own(eventTitle), organizationName, word: registrantWordOf(registrantWord) }
  const hello = say("emails.hello", { firstName: memberName.split(" ")[0] })
  const lead = say("invitationEmails.member.lead", values)
  const bye = say("invitationEmails.member.bye")
  // How signing up works (#1096): the guide's page, a text link under the button.
  const guideUrl = docUrl(signUpGuide(eventKindOf(p.eventKind)))

  const text = [
    hello.text,
    lead.text,
    message ? `\n${message}\n` : ``,
    `📅 ${eventDate}`,
    eventLocation ? `📍 ${eventLocation}` : ``,
    say("invitationEmails.member.signUp").text,
    inviteUrl,
    say("invitationEmails.member.guideText").text,
    guideUrl,
    say("invitationEmails.member.declineText").text,
    declineUrl,
    bye.text,
    say("invitationEmails.member.team", values).text,
  ].filter(Boolean).join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${hello.html} 👋</h2>
    <p style="margin:0 0 1em;color:#555">${lead.html}</p>
    ${message ? `<div style="background:#f3f4f6;padding:14px;border-radius:10px;white-space:pre-wrap;margin-bottom:1em">${own(message).html}</div>` : ""}
    <p style="color:#555">📅 ${escapeHtml(eventDate)}${eventLocation ? `<br>📍 ${own(eventLocation).html}` : ""}</p>
    <p style="margin-top:1.5em">${btn(inviteUrl, say("invitationEmails.member.button").html)}</p>
    <p style="color:#555;font-size:0.9em"><a href="${guideUrl}" style="color:#1d4ed8;text-decoration:underline">${say("invitationEmails.member.guide").html}</a></p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">${bye.html}<br><strong>${escapeHtml(organizationName)}</strong></p>
    <p style="color:#666;font-size:0.8em">${say("invitationEmails.member.declineHtml", {}, { link: (chunks) => `<a href="${declineUrl}" style="color:#2563eb">${chunks}</a>` }).html}</p>
  `, say("invitationEmails.member.preheader", values).text, locale)

  return { subject: say("invitationEmails.member.subject", values).text, html, text }
}
