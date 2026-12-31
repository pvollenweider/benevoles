// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Emails to organizers and admins: new registration, welcome, password reset, product updates.
 */

import type { NotificationPayload } from "../types"
import type { AddressAlertMember } from "@/lib/address-alert"
import { renderMarkdown } from "@/lib/markdown"
import { escapeHtml, btn, wrap, adminShiftUrl, adminStaffingUrl, adminFindReplacementUrl, adminRecentCancellationsUrl, BASE_URL, type RenderedEmail } from "./shared"
import { docUnitHref } from "@/lib/doc-href"
import { WELCOME_HELP_SLUG, welcomeDocLinks } from "@/lib/signup-welcome"
import { siteName } from "@/lib/site"
import { lateLineIn, shiftNameIn, spotLineIn, whenIn } from "./organiser-words"
import { emailTexts, type Said } from "./texts"

// ── Notif admin (interne) ────────────────────────────────────────────────────

export function renderAdminNotification(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    eventTitle: string
    volunteerName: string
    volunteerEmail: string
    shifts: { label: string; roleName: string; date: string; startTime: string; endTime: string }[]
  }
  const { locale, of } = emailTexts(p)
  const say = of("organiserEmails")
  const values = { name: d.volunteerName, email: d.volunteerEmail, event: d.eventTitle, count: d.shifts.length }
  const lead = say("newSignup.text", values)
  const lines = d.shifts.map((s) => say("newSignup.line", { shift: shiftNameIn(say, s.roleName, s.label), when: whenIn(say, s.date, s) }))

  const text = [lead.text, ``, ...lines.map((l) => `  • ${l.text}`)].join("\n")

  const html = wrap(`
    <p>${lead.html}</p>
    <ul style="padding-left:1.2em;line-height:1.8">
      ${lines.map((l) => `<li>${l.html}</li>`).join("")}
    </ul>
  `, say("newSignup.preview", values).text, locale)

  return { subject: say("newSignup.subject", values).text, html, text }
}

// ── Désistement (#559) : admins de l'organisation, place confirmée ou demande ─
//
// Reprend le kind `registration_cancelled`, qui existait sans jamais être envoyé : son contenu
// d'origine (confirmation de désinscription au bénévole lui-même) ne correspond pas à ce dont
// cette notification a besoin (l'équipe prévenue d'un désistement), donc remplacé plutôt que
// doublé avec un nouveau kind.
export function renderWithdrawalAdminNotice(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    eventId: string
    eventTitle: string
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
    /** Less than 24 hours before the start (#946): sent at once, with the start in words. */
    late?: boolean
    startsAt?: string
  }
  const { locale, of } = emailTexts(p)
  const say = of("organiserEmails")
  const values = { event: d.eventTitle, name: d.volunteerName, shift: shiftNameIn(say, d.roleName, d.shiftLabel), when: whenIn(say, d.shiftDate, d) }
  const lateLine = d.late ? lateLineIn(say, d.startsAt) : null
  const shiftUrl = adminShiftUrl(d.eventId, d.shiftId)
  const staffingUrl = adminStaffingUrl(d.eventId)
  // A place left empty with nobody waiting (#869): straight to the members free for this shift.
  const replaceUrl = !d.waitlistTookSpot && d.placesMissing > 0 ? adminFindReplacementUrl(d.eventId, d.shiftId) : null
  const replace = say("withdrawal.replace")
  // A mistake, or a link used by someone else (#809): the place can be put back while it's free.
  const restoreUrl = d.waitlistTookSpot ? null : adminRecentCancellationsUrl(d.eventId)
  const restore = say("withdrawal.restore")
  const lead = say("withdrawal.text", values)
  const spot = spotLineIn(say, d)

  const text = [
    ...(lateLine ? [lateLine.text, ``] : []),
    lead.text,
    ``,
    spot.text,
    ...(d.message ? [``, say("withdrawal.message").text, say("withdrawal.quote", { message: d.message }).text] : []),
    ...(replaceUrl ? [``, replace.text, replaceUrl] : []),
    ``,
    say("withdrawal.seeText").text,
    shiftUrl,
    ``,
    say("withdrawal.staffingText").text,
    staffingUrl,
    ...(restoreUrl ? [``, restore.text, restoreUrl] : []),
  ].join("\n")

  const see = say("withdrawal.see").html
  const html = wrap(`${lateLine ? `
    <p style="color:#991b1b;font-weight:600">${lateLine.html}</p>` : ""}
    <p>${lead.html}</p>
    <p style="color:#555">${spot.html}</p>
    ${d.message ? `<p style="color:#444;background:#f3f4f6;border-radius:8px;padding:10px 14px;white-space:pre-wrap">${escapeHtml(d.message)}</p>` : ""}
    ${replaceUrl
      ? `<p style="color:#555;margin-top:1.25em">${replace.html}</p><p>${btn(replaceUrl, say("withdrawal.replaceButton").html)}</p><p style="margin-top:0.75em"><a href="${shiftUrl}" style="color:#2563eb">${see}</a></p>`
      : `<p style="margin-top:1.25em">${btn(shiftUrl, see)}</p>`}
    <p style="margin-top:0.75em"><a href="${staffingUrl}" style="color:#2563eb">${say("withdrawal.staffing").html}</a></p>
    ${restoreUrl ? `<p style="color:#555;margin-top:1.5em">${restore.html} <a href="${restoreUrl}" style="color:#1d4ed8;text-decoration:underline">${say("withdrawal.restoreLink").html}</a></p>` : ""}
  `, say(d.late ? "withdrawal.previewLate" : "withdrawal.preview", values).text, locale)

  return { subject: say(d.late ? "withdrawal.subjectLate" : "withdrawal.subject", values).text, html, text }
}

// ── Réinitialisation mot de passe ────────────────────────────────────────────

export function renderPasswordReset(p: NotificationPayload): RenderedEmail {
  const d = p.data as { adminName: string; resetUrl: string }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const hello = say("helloName", { name: d.adminName })

  const text = [hello.text, ``, say("reset.linkText").text, d.resetUrl, ``, say("reset.notYouText").text].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${say("reset.title").html}</h2>
    <p>${hello.html}</p>
    <p>${say("reset.asked").html}</p>
    <p style="margin-top:1.5em">${btn(d.resetUrl, say("reset.button").html)}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">${say("reset.valid").html}</p>
  `, say("reset.preview").text, locale)

  return { subject: say("reset.subject").text, html, text }
}

// ── Bienvenue après activation du compte admin ───────────────────────────────

export function renderAdminWelcome(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    adminName: string
    organizationName: string
    adminUrl: string
  }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const values = { organisation: d.organizationName, site: siteName() }
  const active = say("welcome.text", values)

  const text = [
    say("helloName", { name: d.adminName }).text,
    ``,
    active.text,
    ``,
    say("welcome.linkText").text,
    d.adminUrl,
    ``,
    say("welcome.wish").text,
    say("welcome.team", values).text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${say("welcome.title", { name: d.adminName }).html}</h2>
    <p>${active.html}</p>
    <p style="margin-top:1.5em">${btn(d.adminUrl, say("welcome.open").html)}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">${say("welcome.anytime").html}</p>
  `, say("welcome.preview").text, locale)

  return { subject: say("welcome.subject", values).text, html, text }
}

// ── Nouveautés produit (#200) ─────────────────────────────────────────────────

export function renderProductUpdate(p: NotificationPayload): RenderedEmail {
  const { subject, content, unsubscribeUrl } = p.data as {
    subject: string
    content: string
    unsubscribeUrl: string
  }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const why = say("news.why", { site: siteName() })

  const text = [content, ``, why.text, say("news.stopText", { url: unsubscribeUrl }).text].join("\n")

  const html = wrap(`
    <div style="line-height:1.6">${renderMarkdown(content)}</div>
    <p style="color:#666;font-size:0.8em;margin-top:2em;padding-top:1em;border-top:1px solid #f0f0f0">
      ${why.html}
      ${say("news.stop", {}, { link: (label) => `<a href="${unsubscribeUrl}" style="color:#666">${label}</a>` }).html}
    </p>
  `, subject, locale)

  return { subject, html, text }
}

// ── Résumé quotidien des adresses à vérifier (#599), propriétaires et admins de l'organisation ──

export function renderAddressesToVerifySummary(p: NotificationPayload): RenderedEmail {
  const d = p.data as { count: number; members: { name: string }[]; membersUrl: string }
  const { locale, of } = emailTexts(p)
  const say = of("organiserEmails")
  const count = { count: d.count }
  const intro = say("addresses.intro", count)

  const text = [
    intro.text,
    ``,
    ...d.members.map((m) => `  • ${m.name}`),
    ``,
    say("addresses.seeText").text,
    d.membersUrl,
  ].join("\n")

  const html = wrap(`
    <p>${intro.html}</p>
    <ul style="padding-left:1.2em;line-height:1.8">
      ${d.members.map((m) => `<li>${escapeHtml(m.name)}</li>`).join("")}
    </ul>
    <p style="margin-top:1.25em">${btn(d.membersUrl, say("addresses.see").html)}</p>
  `, say("addresses.preview", count).text, locale)

  return { subject: say("addresses.subject", count).text, html, text }
}

// ── Alerte immédiate : adresse refusée d'une personne attendue bientôt (#1476) ────────────────

export function renderAddressToVerifyAlert(p: NotificationPayload): RenderedEmail {
  const d = p.data as { members: AddressAlertMember[]; membersUrl: string }
  const { locale, of } = emailTexts(p)
  const say = of("organiserEmails")
  const one = d.members.length === 1
  const values = { name: d.members[0]?.name ?? "", count: d.members.length }
  const subject = say(one ? "unreachable.subject" : "unreachable.subjectMany", values).text
  const intro = say(one ? "unreachable.intro" : "unreachable.introMany", values)
  const lines = (m: AddressAlertMember): Said[] => [
    say("unreachable.next", { shift: m.shiftName, when: m.when, event: m.eventTitle }),
    ...(m.refusals ? [{ text: m.refusals, html: escapeHtml(m.refusals) }] : []),
    m.phone ? say("unreachable.phone", { phone: m.phone }) : say("unreachable.noPhone"),
  ]
  const closing = say(one ? "unreachable.closing" : "unreachable.closingMany")

  const text = [
    intro.text,
    ``,
    ...d.members.flatMap((m) => [m.name, ...lines(m).map((l) => `  - ${l.text}`), ``]),
    closing.text,
    ``,
    say("addresses.seeText").text,
    d.membersUrl,
  ].join("\n")

  const html = wrap(`
    <p>${intro.html}</p>
    ${d.members.map((m) => `
    <h2 style="margin:1.1em 0 0.2em;font-size:1em;font-weight:600">${escapeHtml(m.name)}</h2>
    <ul style="margin:0;padding-left:1.2em;line-height:1.6">
      ${lines(m).map((l) => `<li>${l.html}</li>`).join("")}
    </ul>`).join("")}
    <p style="margin-top:1.25em">${closing.html}</p>
    <p style="margin-top:1.25em">${btn(d.membersUrl, say("addresses.see").html)}</p>
  `, subject, locale)

  return { subject, html, text }
}

// ── Nouvelle version disponible (#612), instances auto-hébergées, super admin ────────────────

export function renderReleaseAvailable(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    version: string
    currentVersion: string
    releaseUrl: string
    upgradeDocsUrl: string
  }
  const { locale, of } = emailTexts(p)
  const say = of("operatorEmails")
  const values = { version: d.version, current: d.currentVersion, site: siteName() }
  const lead = say("release.text", values)

  const text = [
    lead.text,
    ``,
    say("release.notesText").text,
    d.releaseUrl,
    ``,
    say("release.docsText").text,
    d.upgradeDocsUrl,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${say("release.title").html}</h2>
    <p>${lead.html}</p>
    <p style="margin-top:1.5em">${btn(d.releaseUrl, say("release.notes").html)}</p>
    <p style="margin-top:0.75em"><a href="${d.upgradeDocsUrl}" style="color:#2563eb">${say("release.docs").html}</a></p>
  `, say("release.preview", values).text, locale)

  return { subject: say("release.subject", values).text, html, text }
}


/** Alert to the operator (#810): a title, a sentence, a link to the super admin space. No personal data. */
export function renderOperatorAlert(p: NotificationPayload): RenderedEmail {
  const d = p.data as { title: string; message: string; url: string | null }
  const { locale, of } = emailTexts(p)
  const subject = d.title
  const text = [d.message, ...(d.url ? ["", d.url] : [])].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${escapeHtml(d.title)}</h2>
    <p>${escapeHtml(d.message)}</p>
    ${d.url ? `<p style="margin-top:1.5em">${btn(d.url, of("operatorEmails")("alertOpen").html)}</p>` : ""}
  `, d.message, locale)
  return { subject, html, text }
}


/**
 * Confirmation of a self-service sign-up (#810). Contains **no text typed on the form** (neither
 * the association's nor the person's name): the form can send this email to any address, so
 * anything typed there could be used to phish from benevol.app's domain. The association's name
 * appears only on the confirmation page, on benevol.app, after the click.
 */
export function renderSignupConfirmation(p: NotificationPayload): RenderedEmail {
  const d = p.data as { confirmUrl: string; hours: number }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const values = { site: siteName(), hours: d.hours }
  const [hello, notYou] = [say("hello"), say("confirm.notYou")]
  const text = [hello.text, ``, say("confirm.linkText", values).text, d.confirmUrl, ``, notYou.text].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${say("confirm.title").html}</h2>
    <p>${hello.html}</p>
    <p>${say("confirm.link", values).html}</p>
    <p style="margin-top:1.5em">${btn(d.confirmUrl, say("confirm.button").html)}</p>
    <p style="color:#4b5563;font-size:0.9em;margin-top:1.5em">${notYou.html}</p>
  `, say("confirm.preview", values).text, locale)
  return { subject: say("confirm.subject", values).text, html, text }
}

/**
 * The link to choose a password, right after a self-service sign-up is confirmed (#810). The
 * browser already goes there; this email is the copy for a person who closed the page, since an
 * inactive account cannot use « Mot de passe oublié ». No typed text, like the confirmation: it
 * goes to the address that has just been confirmed.
 */
export function renderSignupAccountLink(p: NotificationPayload): RenderedEmail {
  const d = p.data as { inviteUrl: string; days: number }
  const { locale, of, own } = emailTexts(p)
  const say = of("accountEmails")
  const values = { site: siteName(), days: d.days }
  const docs = welcomeDocLinks(BASE_URL)
  const help = `${BASE_URL}${docUnitHref(WELCOME_HELP_SLUG)}`
  const [title, hello, created, waiting] = [say("start.title", values), say("hello"), say("start.created", values), say("start.waiting")]
  const text = [
    title.text,
    ``,
    hello.text,
    ``,
    created.text,
    ``,
    say("start.linkText", values).text,
    d.inviteUrl,
    ``,
    waiting.text,
    ``,
    say("start.docsText").text,
    ...docs.map((l) => `- ${say("start.doc", { title: l.label, url: l.url }).text}`),
    ``,
    say("start.helpText", { url: help }).text,
  ].join("\n")
  const link = (label: string) => `<a href="${escapeHtml(help)}" style="color:#1d4ed8;text-decoration:underline">${label}</a>`
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${title.html}</h2>
    <p>${hello.html}</p>
    <p>${created.html}</p>
    <p>${say("start.link", values).html}</p>
    <p style="margin-top:1.5em">${btn(d.inviteUrl, say("choosePassword").html)}</p>
    <p style="margin-top:1.5em">${waiting.html}</p>
    <h3 style="margin:1.5em 0 0.5em;font-size:1em">${say("start.docs").html}</h3>
    <ul style="margin:0 0 1em 1.25em;padding-left:0">${docs.map((l) => `<li style="margin:0.25em 0"><a href="${escapeHtml(l.url)}" style="color:#1d4ed8;text-decoration:underline">${own(l.label).html}</a></li>`).join("")}</ul>
    <p style="color:#4b5563;font-size:0.9em;margin-top:1.5em">${say("start.help", {}, { link }).html}</p>
  `, say("start.preview", values).text, locale)
  return { subject: say("start.subject", values).text, html, text }
}

/** The operator validated a space created by self-service sign-up (#810): it can publish and email. */
export function renderSpaceApproved(p: NotificationPayload): RenderedEmail {
  const d = p.data as { adminName: string; organizationName: string; adminUrl: string }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const values = { site: siteName(), organisation: d.organizationName }
  const [hello, active] = [say("helloName", { name: d.adminName }), say("approved.text", values)]
  const text = [hello.text, ``, active.text, ``, d.adminUrl].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${say("approved.title").html}</h2>
    <p>${hello.html}</p>
    <p>${active.html}</p>
    <p style="margin-top:1.5em">${btn(d.adminUrl, say("approved.open").html)}</p>
  `, say("approved.preview", values).text, locale)
  return { subject: say("approved.subject", values).text, html, text }
}


// ── Anonymisation des événements passés (#813) : préavis unique, 30 jours avant le premier lot ──

export function renderPastEventNotice(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    organizationName: string
    /** « lundi 9 novembre 2026 », in the organisation's zone. */
    firstBatchOn: string
    /** Every concerned event: the organisation must know which ones to export. */
    events: { title: string; ended: string }[]
    registrations: number
    membersOnlyOld: number
  }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const day = { day: d.firstBatchOn }
  const guideUrl = `${BASE_URL}${docUnitHref("exporter-et-conserver-ses-donnees")}`
  const membersUrl = `${BASE_URL}/admin/members`
  const [title, hello, before, after] = [say("pastEvents.title"), say("hello"), say("pastEvents.before", day), say("pastEvents.after")]
  const intro = say("pastEvents.intro", { ...day, site: siteName(), organisation: d.organizationName, events: d.events.length, registrations: d.registrations })
  const events = d.events.map((e) => say("pastEvents.event", e))
  const gone = (["contact", "answers", "access"] as const).map((k) => say(`pastEvents.goneItems.${k}`))
  const kept = (["events", "members"] as const).map((k) => say(`pastEvents.keptItems.${k}`))
  const inactive = d.membersOnlyOld > 0 ? say("pastEvents.inactive", { count: d.membersOnlyOld }) : null
  const items = (list: Said[]) => list.map((l) => `- ${l.text}`)
  const h3 = (heading: Said) => `<h3 style="margin:1.5em 0 0.5em;font-size:1em">${heading.html}</h3>`
  const ul = (list: Said[]) => `<ul style="margin:0 0 1em 1.25em;padding-left:0">${list.map((l) => `<li style="margin:0.25em 0">${l.html}</li>`).join("")}</ul>`

  const text = [
    title.text,
    ``,
    hello.text,
    ``,
    intro.text,
    ...items(events),
    ``,
    before.text,
    ``,
    say("pastEvents.goneText").text,
    ...items(gone),
    ``,
    say("pastEvents.keptText").text,
    ...items(kept),
    ...(inactive ? [``, inactive.text, say("pastEvents.membersText", { url: membersUrl }).text] : []),
    ``,
    after.text,
    ``,
    say("pastEvents.guideText", { url: guideUrl }).text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${title.html}</h2>
    <p>${hello.html}</p>
    <p>${intro.html}</p>
    ${ul(events)}
    <p><strong>${before.html}</strong></p>
    ${h3(say("pastEvents.gone"))}
    ${ul(gone)}
    ${h3(say("pastEvents.kept"))}
    ${ul(kept)}
    ${inactive ? `<p>${inactive.html}</p><p><a href="${escapeHtml(membersUrl)}" style="color:#1d4ed8;text-decoration:underline">${say("pastEvents.members").html}</a></p>` : ""}
    <p>${after.html}</p>
    <p style="margin-top:1.25em">${btn(guideUrl, say("pastEvents.guide").html)}</p>
  `, say("pastEvents.preview", day).text, locale)

  return { subject: say("pastEvents.subject", day).text, html, text }
}

// ── Lien « Réactiver mon espace » (#811) ─────────────────────────────────────

export function renderOrgReactivation(p: NotificationPayload): RenderedEmail {
  const d = p.data as { adminName: string; organizationName: string; reactivateUrl: string; hours: number }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const values = { organisation: d.organizationName, site: siteName(), hours: d.hours }
  const [title, hello, intro, how] = [say("reactivate.title"), say("helloName", { name: d.adminName }), say("reactivate.intro", values), say("reactivate.how", values)]
  const [after, notYou] = [say("reactivate.after"), say("reactivate.notYou")]

  const text = [
    title.text,
    ``,
    hello.text,
    ``,
    intro.text,
    ``,
    how.text,
    d.reactivateUrl,
    ``,
    after.text,
    ``,
    notYou.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${title.html}</h2>
    <p>${hello.html}</p>
    <p>${intro.html}</p>
    <p>${how.html}</p>
    <p style="margin-top:1.5em">${btn(d.reactivateUrl, say("reactivate.button").html)}</p>
    <p style="font-size:0.9em;word-break:break-all">${say("copyLink", { url: d.reactivateUrl }).html}</p>
    <p>${after.html}</p>
    <p style="color:#555;font-size:0.9em;margin-top:2em">${notYou.html}</p>
  `, say("reactivate.preview", values).text, locale)

  return { subject: say("reactivate.subject", values).text, html, text }
}

// ── Vérification périodique des espaces inactifs (#811) ──────────────────────

export function renderOrgInactivityNotice(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    step: "first" | "second" | "last"
    organizationName: string
    /** « 12 mars 2025 », or null when never measured. */
    lastActivity: string | null
    /** « mardi 23 décembre 2026 »: the last day to answer; the space may be deactivated after it. */
    deactivationOn: string
    keepUrl: string
    /** « 3 septembre 2026 »: when the previous message left (#1114); absent in older payloads. */
    previousSentOn?: string | null
    /** The last day an earlier message announced, when this one moves it later (#1114). */
    previousDeactivationOn?: string | null
  }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const values = { organisation: d.organizationName, site: siteName(), day: d.deactivationOn }
  const loginUrl = `${BASE_URL}/admin/login`
  const [title, hello] = [say("inactive.title"), say("hello")]
  const intro = d.lastActivity ? say("inactive.introSince", { ...values, since: d.lastActivity }) : say("inactive.intro", values)
  const deadline = say("inactive.deadline", values)
  const changed = d.previousDeactivationOn ? say("inactive.changed", { day: d.previousDeactivationOn }) : null
  const [keep, consequence, why] = [say("inactive.keep"), say("inactive.consequence"), say("inactive.why")]
  const wrote = d.previousSentOn ? say("inactive.wroteOn", { day: d.previousSentOn }) : say("inactive.wrote")
  const reminder = d.step === "first" ? null : d.step === "second" ? wrote : say("inactive.lastMessage", { wrote })

  const text = [
    title.text,
    ``,
    hello.text,
    ``,
    ...(reminder ? [reminder.text, ``] : []),
    intro.text,
    ``,
    deadline.text,
    ...(changed ? [changed.text] : []),
    ``,
    keep.text,
    say("inactive.linkText", { url: d.keepUrl }).text,
    ``,
    consequence.text,
    ``,
    why.text,
    ``,
    say("inactive.signInText", { url: loginUrl }).text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${title.html}</h2>
    <p>${hello.html}</p>
    ${reminder ? `<p>${reminder.html}</p>` : ""}
    <p>${intro.html}</p>
    <p><strong>${deadline.html}</strong></p>
    ${changed ? `<p>${changed.html}</p>` : ""}
    <p>${keep.html}</p>
    <p style="margin-top:1.5em">${btn(d.keepUrl, say("inactive.button").html)}</p>
    <p style="font-size:0.9em;word-break:break-all">${say("copyLink", { url: d.keepUrl }).html}</p>
    <p>${consequence.html}</p>
    <p>${why.html}</p>
    <p><a href="${escapeHtml(loginUrl)}" style="color:#1d4ed8;text-decoration:underline">${say("inactive.signIn").html}</a></p>
  `, say("inactive.preview", values).text, locale)

  return { subject: say(`inactive.subject.${d.step}`, values).text, html, text }
}

export function renderOrgInactivityDeactivated(p: NotificationPayload): RenderedEmail {
  const d = p.data as { organizationName: string; deactivatedOn: string }
  const { locale, of } = emailTexts(p)
  const say = of("accountEmails")
  const values = { organisation: d.organizationName, site: siteName(), day: d.deactivatedOn }
  const reactivateUrl = `${BASE_URL}/admin/reactivate`
  const [title, hello, what, kept] = [say("deactivated.title"), say("hello"), say("deactivated.text", values), say("deactivated.kept")]

  const text = [title.text, ``, hello.text, ``, what.text, ``, kept.text, say("deactivated.linkText", { url: reactivateUrl }).text].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${title.html}</h2>
    <p>${hello.html}</p>
    <p>${what.html}</p>
    <p>${kept.html}</p>
    <p style="margin-top:1.5em">${btn(reactivateUrl, say("reactivate.button").html)}</p>
  `, say("deactivated.preview").text, locale)

  return { subject: say("deactivated.subject", values).text, html, text }
}

// ── Rappel à qui s'occupe d'un jalon (#985) ──────────────────────────────────────────────────

export function renderMilestoneOwnerReminder(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    ownerName: string
    eventId: string
    eventTitle: string
    milestoneTitle: string
    /** « samedi 17 octobre », the due day as picked. */
    dueDateLabel: string
    /** 0 on the due day, up to MILESTONE_REMINDER_DAYS before. */
    daysLeft: number
  }
  const { locale, of } = emailTexts(p)
  const say = of("organiserEmails")
  const values = { title: d.milestoneTitle, event: d.eventTitle, day: d.dueDateLabel, when: say("milestone.when", { days: Math.max(0, d.daysLeft) }) }
  const eventUrl = `${BASE_URL}/admin/events/${d.eventId}`
  const [hello, intro, next] = [say("helloName", { name: d.ownerName }), say("milestone.intro", values), say("milestone.next")]

  const text = [
    hello.text,
    ``,
    intro.text,
    ``,
    next.text,
    ``,
    say("milestone.openText").text,
    eventUrl,
  ].join("\n")

  const html = wrap(`
    <p>${hello.html}</p>
    <p>${intro.html}</p>
    <p>${next.html}</p>
    <p style="margin-top:1.25em">${btn(eventUrl, say("milestone.open").html)}</p>
  `, say("milestone.preview", values).text, locale)

  return { subject: say("milestone.subject", values).text, html, text }
}
