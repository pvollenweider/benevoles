// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Invitations: an admin invited to an organization, a front-desk access. A member invited to an
 * event is in member-invite.ts.
 */

import type { NotificationPayload } from "../types"
import { btn, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"
import { siteName } from "@/lib/site"

// ── Invitation d'un admin ────────────────────────────────────────────────────

export function renderAdminInvite(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    adminName: string
    organizationName: string
    inviteUrl: string
  }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const values = { organisation: d.organizationName, site: siteName() }
  const [hello, lead] = [say("helloName", { name: d.adminName }), say("invite.text", values)]

  const text = [hello.text, ``, lead.text, ``, say("invite.linkText").text, d.inviteUrl].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p>${lead.html}</p>
    <p style="margin-top:1.5em">${btn(d.inviteUrl, say("invite.create").html)}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">${say("invite.valid").html}</p>
  `, say("invite.preview").text, locale)

  return { subject: say("invite.subject", values).text, html, text }
}

// ── Invitation à un accès accueil, limité à un événement (#1142) ─────────────

export function renderFrontDeskInvite(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    adminName: string
    organizationName: string
    eventTitle: string
    /** « du 12 au 14 juin 2026 » or « le 14 juin 2026 », in the organisation's calendar. */
    eventDates: string
    /** « 14 juin 2026 »: the event's last day. */
    untilLabel: string
    /** Null when the owner's account has no name. */
    inviterName: string | null
    inviteUrl: string
  }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const values = { organisation: d.organizationName, event: d.eventTitle, dates: d.eventDates, day: d.untilLabel, inviter: d.inviterName || say("frontDesk.inviter").text, site: siteName() }
  const [hello, lead, allows, until, only] = [say("helloName", { name: d.adminName }), say("frontDesk.text", values), say("frontDesk.allows"), say("frontDesk.until", values), say("frontDesk.only")]

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    allows.text,
    until.text,
    ``,
    say("frontDesk.linkText").text,
    d.inviteUrl,
    ``,
    only.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p>${lead.html}</p>
    <p>${allows.html}</p>
    <p>${until.html}</p>
    <p style="margin-top:1.5em">${btn(d.inviteUrl, say("choosePassword").html)}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">${say("invite.valid").html}</p>
    <p>${only.html}</p>
  `, say("frontDesk.preview", values).text, locale)

  return { subject: say("frontDesk.subject", values).text, html, text }
}
