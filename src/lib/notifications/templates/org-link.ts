// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The organisation-wide personal link (#1429, lot A): « J'ai perdu mon lien » and « Retrouver
 * toutes mes inscriptions » send the same one email; « Renouveler mon lien » sends the renewed
 * one. Both state the scope and the privacy rule, in « tu » (PRODUCT.md).
 */

import type { NotificationPayload } from "../types"
import { btn, orgPersonalPageUrl, wrap, type RenderedEmail } from "./shared"
import { emailTexts } from "./texts"

type OrgLinkData = {
  volunteerName: string
  organizationName: string
  orgSlug?: string
  orgToken: string
}

function renderLink(p: NotificationPayload, renewed: boolean): RenderedEmail {
  const d = p.data as OrgLinkData
  const { locale, say } = emailTexts(p)
  const values = { organizationName: d.organizationName }
  const url = orgPersonalPageUrl(d.orgSlug, d.orgToken)
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const oldLink = renewed ? say("volunteerEmails.allSignups.oldLink") : null
  const scope = say("volunteerEmails.allSignups.scope", values)
  const cancel = say("volunteerEmails.allSignups.cancel")
  const soon = say("volunteerEmails.allSignups.soon")

  const text = [
    hello.text,
    ``,
    say(renewed ? "volunteerEmails.allSignups.leadTextNew" : "volunteerEmails.allSignups.leadText", values).text,
    url,
    ``,
    ...(oldLink ? [oldLink.text, ``] : []),
    scope.text,
    ``,
    cancel.text,
    ``,
    soon.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">${hello.html} 👋</h2>
    <p style="color:#555;margin:0 0 1.25em">${say(renewed ? "volunteerEmails.allSignups.leadHtmlNew" : "volunteerEmails.allSignups.leadHtml", values).html}</p>
    <p style="margin-top:1.5em">${btn(url, say("volunteerEmails.allSignups.button").html)}</p>${oldLink ? `
    <p style="color:#555;font-size:0.9em;margin-top:1em"><strong>${oldLink.html}</strong></p>` : ""}
    <p style="color:#555;font-size:0.9em;margin-top:1.5em">${scope.html}</p>
    <p style="color:#666;font-size:0.85em;margin-top:1em">${cancel.html}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">${soon.html}</p>
  `, say(renewed ? "volunteerEmails.allSignups.preheaderNew" : "volunteerEmails.allSignups.preheader", values).text, locale)

  return { subject: say(renewed ? "volunteerEmails.allSignups.subjectNew" : "volunteerEmails.allSignups.subject", values).text, html, text }
}

export const renderOrgPersonalLink = (p: NotificationPayload): RenderedEmail => renderLink(p, false)
export const renderOrgPersonalLinkRenewed = (p: NotificationPayload): RenderedEmail => renderLink(p, true)
