// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Helpers shared by every email template: base URL, personal-page links, HTML escaping,
 * button and the HTML layout around each email.
 */

import { teamNameOf } from "@/lib/team-name"
import { orgBaseUrl } from "@/lib/urls"
import { escapeHtml } from "@/lib/html-escape"
import { orgPersonalPagePath } from "@/lib/org-link-paths"
import { ORG_EMAIL_SCOPE_SENTENCE } from "@/lib/org-personal-page"
import { onSiteContact, readBeforePages, shiftInfoLines, telHref, type ShiftInfo, type ShiftInfoLine, type ShiftInfoTexts } from "../../shift-info"
import frShiftInfo from "../../../../messages/fr/shift-info.json"
import { siteDomain, siteName } from "@/lib/site"
import { docHref, type AdminHelpTarget } from "@/lib/help-links"

export const BASE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "")

export function myPageUrl(orgSlug: string | undefined, editToken: string): string {
  const base = orgSlug ? orgBaseUrl(orgSlug) : BASE_URL
  return `${base}/my/${editToken}`
}

/** The organisation-wide personal page (#1429): one link for every registration of the member. */
export function orgPersonalPageUrl(orgSlug: string | undefined, token: string): string {
  const base = orgSlug ? orgBaseUrl(orgSlug) : BASE_URL
  return `${base}${orgPersonalPagePath(token)}`
}

/** The main button of every general email (#1429, lot B). */
export const ORG_LINK_BUTTON_LABEL = "Mes inscriptions"

export type OrgLinkInEmail = { url: string; scope: string }

/**
 * The organisation-wide link an email carries, when the payload has one (#1429, lot B): its URL
 * and the one-sentence scope under the button. Null drops back to the event personal link, which
 * keeps the emails sent by a preview or an older queued row working.
 */
export function orgLinkInEmail(data: {
  orgToken?: string | null
  orgSlug?: string
  organizationName?: string | null
}): OrgLinkInEmail | null {
  if (!data.orgToken || !data.organizationName) return null
  return { url: orgPersonalPageUrl(data.orgSlug, data.orgToken), scope: ORG_EMAIL_SCOPE_SENTENCE(data.organizationName) }
}

/**
 * The association's own name for a sentence, never « l'organisation »: volunteers know the club or
 * the cause, not an « organisation ». Only after « par » or as an object (« préviens Les Amis du
 * Parc »): after « de » or « à » a name in « Le » or « Les » would need a contraction, and as a
 * subject a plural name would need another verb. The email channel adds the name to every payload
 * of an organisation; « l'équipe » is for a payload without one.
 */
export function teamName(data: { organizationName?: string | null }): string {
  return teamNameOf(data.organizationName)
}

/** The closing line signed by the association, when its name is known. */
export function signature(data: { organizationName?: string | null }, thanks: string): { text: string[]; html: string } {
  const name = data.organizationName?.trim()
  return {
    text: name ? [thanks, name] : [thanks],
    html: `<p style="color:#666;font-size:0.85em;margin-top:2em">${escapeHtml(thanks)}${name ? `<br><strong>${escapeHtml(name)}</strong>` : ""}</p>`,
  }
}

/** The short scope sentence under the « Mes inscriptions » button. */
export function orgLinkScopeHtml(link: OrgLinkInEmail): string {
  return `<p style="color:#666;font-size:0.85em;margin-top:0.5em">${escapeHtml(link.scope)}</p>`
}

/**
 * A page of the documentation, absolute (#1096): /doc is served by the app's own domain, the one
 * the emails' admin links use too.
 */
export function docUrl(target: AdminHelpTarget): string {
  return `${BASE_URL}${docHref(target)}`
}

/** The page « Mes disponibilités » of a person asked (#1146): their own link, on the organisation's host. */
export function availabilityPageUrl(orgSlug: string | undefined, token: string): string {
  const base = orgSlug ? orgBaseUrl(orgSlug) : BASE_URL
  return `${base}/disponibilites/${token}`
}

export function leaderPageUrl(orgSlug: string | undefined, token: string): string {
  const base = orgSlug ? orgBaseUrl(orgSlug) : BASE_URL
  return `${base}/leader/${token}`
}

/** Admin login lives on the app's own domain, not an org subdomain (#559). */
export function adminShiftUrl(eventId: string, shiftId: string): string {
  return `${BASE_URL}/admin/events/${eventId}/registrations?shift=${shiftId}`
}

/** The « Annulations récentes » section of an event's registrations page (#809). */
export function adminRecentCancellationsUrl(eventId: string): string {
  return `${BASE_URL}/admin/events/${eventId}/registrations#annulations`
}

/** « Chercher des bénévoles » with this shift already selected (#869): the members free for it. */
export function adminFindReplacementUrl(eventId: string, shiftId: string): string {
  return `${BASE_URL}/admin/events/${eventId}/staffing/search?shift=${encodeURIComponent(shiftId)}`
}

/** The event's questions and the summary of their answers (#686), linked from #984's email. */
export function adminQuestionsUrl(eventId: string): string {
  return `${BASE_URL}/admin/events/${eventId}/questions`
}

export function adminStaffingUrl(eventId: string): string {
  return `${BASE_URL}/admin/events/${eventId}/staffing`
}

/** The members list, filtered on « Adresses à vérifier » (#599): same admin-domain rule as the
 * other admin links above. */
export function adminMembersToVerifyUrl(): string {
  return `${BASE_URL}/admin/members?verify=1`
}

export { escapeHtml }

/** The value of one line: the contact's number as a tappable `tel:` link (#560), the place with its map link. */
function lineHtml(l: ShiftInfoLine, info: ShiftInfo, texts: ShiftInfoTexts): string {
  const contact = l.kind === "contact" || l.kind === "dayContact" ? onSiteContact(info) : null
  if (contact?.phone) {
    return `${contact.name ? `${escapeHtml(contact.name)}, ` : ""}<a href="${escapeHtml(telHref(contact.phone))}">${escapeHtml(contact.phone)}</a>`
  }
  return `${escapeHtml(l.text)}${l.href ? `${texts.colon}<a href="${escapeHtml(l.href)}">${texts.mapInEmail}</a>` : ""}`
}

/**
 * Place, contact and instructions of a shift as small lines under it (#397), then the
 * information pages attached to its poste (#1324): one link per page, the title only, never the
 * content.
 */
export function shiftInfoHtml(info: ShiftInfo, texts: ShiftInfoTexts = frShiftInfo): string {
  const lines = shiftInfoLines(info, texts)
  const pages = readBeforePages(info)
  if (lines.length === 0 && pages.length === 0) return ""
  const pagesHtml = pages.map((p) => `<div><a href="${escapeHtml(p.url)}" style="color:#1d4ed8;text-decoration:underline">${escapeHtml(texts.readBefore)}${texts.colon}${escapeHtml(p.title)}</a></div>`).join("")
  return `<div style="color:#444;font-size:0.85em;margin-top:4px">${lines.map((l) => `<div>${escapeHtml(l.label)}${texts.colon}${lineHtml(l, info, texts)}</div>`).join("")}${pagesHtml}</div>`
}

export function btn(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="background:#2563eb;color:#fff;padding:11px 22px;border-radius:8px;text-decoration:none;display:inline-block;font-weight:600;font-size:14px">${label}</a>`
}

/** Opening tag of the white card of every email: the organization's logo goes right after it. */
export const EMAIL_CARD_OPEN = `<div style="max-width:560px;text-align:left;background:#ffffff;border-radius:14px;padding:36px 36px 24px;color:#111111;line-height:1.6;box-shadow:0 1px 4px rgba(0,0,0,0.07);">`

/**
 * Puts the organization's logo (#300) at the top of a wrapped email's card. The text version is
 * left as is: the logo carries no information of its own.
 */
export function withOrgLogo(html: string, logoHtml: string | null): string {
  if (!logoHtml) return html
  const at = html.indexOf(EMAIL_CARD_OPEN)
  if (at < 0) return html
  const end = at + EMAIL_CARD_OPEN.length
  return `${html.slice(0, end)}\n${logoHtml}${html.slice(end)}`
}

// preheader = invisible text shown in inbox preview after the subject line
// lang: on <html>, and on the card too, since webmails often drop <html>; nothing changes in French.
export function wrap(inner: string, preheader?: string, lang = "fr"): string {
  const ph = preheader
    ? `<div style="display:none;font-size:1px;color:#f5f5f5;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>`
    : ""
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,system-ui,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
${ph}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;">
<tr><td align="center" style="padding:32px 16px 24px;">
<!-- align="center" above only centers this table CELL on the page; text-align is inherited CSS,
     so without an explicit override here every unstyled heading/paragraph inside would inherit
     "center" too instead of reading left-aligned like normal body text. -->
${EMAIL_CARD_OPEN}
${lang === "fr" ? inner : `<div lang="${lang}">${inner}</div>`}
<div style="margin-top:32px;padding-top:16px;border-top:1px solid #f0f0f0;font-size:12px;color:#666;text-align:center;">
  <a href="https://${siteDomain()}" style="color:#666;text-decoration:none;">${escapeHtml(siteName())}</a>
</div>
</div>
</td></tr>
</table>
</body>
</html>`
}

export type RenderedEmail = {
  subject: string
  html: string
  text: string
}
