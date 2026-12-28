// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Volunteer registration lifecycle: confirmation, request on approval and its refusal,
 * cancellation, removal from a shift by the organization, change or cancellation of a shift,
 * personal link resent.
 */

import { confirmationVariables, fillVariables } from "../../message-variables"
import { renderMarkdownWithVariables } from "../../markdown"
import { dayLabel, spokenShift } from "../../spoken-time"
import type { NotificationPayload } from "../types"
import { digestItems } from "../digest-items"
import { eventPublicUrl } from "@/lib/urls"
import { clockTime } from "../../gantt-utils"
import { shiftInfoText, withReadBeforeOnce, type ShiftInfo } from "../../shift-info"
import { myPageUrl, docUrl, escapeHtml, shiftInfoHtml, btn, wrap, orgLinkInEmail, orgLinkScopeHtml, ORG_LINK_BUTTON_LABEL, signature, teamName, type RenderedEmail } from "./shared"
import { SECTION_DOC_LINKS } from "@/lib/help-links"

/** « samedi 10 octobre » from the « 10/10/2026 » the senders format, for {date} mid-sentence; as given otherwise. */
function spokenDay(date: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date)
  if (!m) return date
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
  return dayLabel(iso).toLocaleLowerCase("fr")
}

// ── Inscription confirmée ────────────────────────────────────────────────────

/** The reminder of a sign-up during an absence (#1923): text first, the colour only adds to it. */
export const ABSENCE_NOTICE_PREFIX = "Attention\u00a0: "
export function absenceNoticeHtml(notice: string): string {
  return `<p style="background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:12px 14px;margin-top:1em;color:#78350f;font-size:0.9em"><strong>${ABSENCE_NOTICE_PREFIX}</strong>${escapeHtml(notice)}</p>`
}

export function renderConfirmation(p: NotificationPayload): RenderedEmail {
  const { volunteerName, eventTitle, shifts, editToken, orgSlug, confirmationMessage, cancelNotice, orgToken, organizationName, absenceNotice } = p.data as {
    volunteerName: string
    eventTitle: string
    shifts: ({ label: string; date: string; startTime: string; endTime: string } & ShiftInfo)[]
    editToken: string
    orgSlug?: string
    confirmationMessage?: string
    /** The event's earlier self-cancellation deadline in one sentence (#946); absent = until the start. */
    cancelNotice?: string | null
    /** The organisation-wide link (#1429, lot B), issued when the email is queued. */
    orgToken?: string
    organizationName?: string
    /** Some dates fall during the person's absence (#1923). */
    absenceNotice?: string
  }
  const org = orgLinkInEmail({ orgToken, orgSlug, organizationName })
  const editUrl = org?.url ?? myPageUrl(orgSlug, editToken)
  const firstName = volunteerName.split(" ")[0]
  // One link per page, even when several confirmed shifts are on the same poste (#1324).
  const shiftsWithPages = withReadBeforeOnce(shifts)
  // The organizer's message may use {prénom}, {créneau}, {date}, {heure}: filled here as on the
  // confirmation page and the personal page, never sent raw. The text part substitutes plainly;
  // the HTML part parses the organizer's Markdown first and inserts the values as literal text,
  // so a first name can never become a link (#1046).
  const vars = confirmationVariables(firstName, shifts[0] && { label: shifts[0].label, day: spokenDay(shifts[0].date), startTime: shifts[0].startTime })
  const message = confirmationMessage ? fillVariables(confirmationMessage, vars) : undefined
  const messageHtml = confirmationMessage ? renderMarkdownWithVariables(confirmationMessage, vars) : undefined
  const subject = `Inscription confirmée — ${eventTitle} 🎉`
  // What the personal page is for (#1096): the guide's page, a text link under the button.
  const guideUrl = docUrl(SECTION_DOC_LINKS.benevole.personalPage)
  const guideLabel = "Comment fonctionne ta page « Mes inscriptions »"

  const text = [
    `Hello ${firstName} !`,
    ``,
    `Super, ton inscription pour ${eventTitle} est confirmée !`,
    ``,
    `Tes créneaux :`,
    ...shiftsWithPages.flatMap((s) => [`  • ${s.label} · ${s.date} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}`, ...shiftInfoText(s).map((l) => `      ${l}`)]),
    ``,
    ...(absenceNotice ? [`${ABSENCE_NOTICE_PREFIX}${absenceNotice}`, ``] : []),
    ...(message ? [message, ``] : []),
    `Un empêchement ? Tu peux gérer tes inscriptions ici :`,
    editUrl,
    ...(org ? [org.scope] : []),
    ...(cancelNotice ? [cancelNotice] : []),
    ``,
    `${guideLabel} :`,
    guideUrl,
    ``,
    `Un grand M E R C I et à très vite !`,
  ].join("\n")

  const preheader = `${shifts.length} créneau${shifts.length > 1 ? "x" : ""} confirmé${shifts.length > 1 ? "s" : ""} — on a hâte de te retrouver !`
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} ! 🎉</h2>
    <p style="margin:0 0 1.25em;color:#555">Super, ton inscription pour <strong>${escapeHtml(eventTitle)}</strong> est confirmée !</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px">
      ${shiftsWithPages.map((s) => `
        <div style="padding:6px 0;border-bottom:1px solid #e5e7eb">
          <strong style="color:#111">${escapeHtml(s.label)}</strong>
          <span style="color:#666;font-size:0.9em"> · ${escapeHtml(s.date)} · ${escapeHtml(clockTime(s.startTime))}–${escapeHtml(clockTime(s.endTime))}</span>
          ${shiftInfoHtml(s)}
        </div>`).join("")}
    </div>${absenceNotice ? `
    ${absenceNoticeHtml(absenceNotice)}` : ""}
    ${messageHtml ? `<div style="background:#eff6ff;border-radius:8px;padding:14px 16px;margin-top:1em;font-size:0.9em;color:#1e40af;">${messageHtml}</div>` : ""}
    <p style="margin-top:1.5em">${btn(editUrl, org ? ORG_LINK_BUTTON_LABEL : "Gérer mes inscriptions")}</p>${org ? orgLinkScopeHtml(org) : ""}${cancelNotice ? `
    <p style="color:#555;font-size:0.9em">${escapeHtml(cancelNotice)}</p>` : ""}
    <p style="color:#555;font-size:0.9em"><a href="${guideUrl}" style="color:#1d4ed8;text-decoration:underline">${guideLabel}</a></p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">Un grand M E R C I et à très vite ! 🙌</p>
  `, preheader)

  return { subject, html, text }
}

// ── Demande d'inscription (créneau sur validation, #484) ────────────────────

export function renderRegistrationRequested(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    shifts: { label: string; date: string; startTime: string; endTime: string }[]
    editToken: string
    orgSlug?: string
    absenceNotice?: string
    organizationName?: string
  }
  const editUrl = myPageUrl(d.orgSlug, d.editToken)
  const sign = signature(d, "Merci !")
  const firstName = d.volunteerName.split(" ")[0]
  const many = d.shifts.length > 1
  const subject = `Demande reçue — ${d.eventTitle}`

  const text = [
    `Hello ${firstName} !`,
    ``,
    `Ta demande pour ${d.eventTitle} est bien reçue. ${many ? "Ces créneaux sont" : "Ce créneau est"} sur validation : ce n'est pas encore une inscription confirmée.`,
    ``,
    ...d.shifts.map((s) => `  • ${s.label} · ${s.date} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}`),
    ``,
    ...(d.absenceNotice ? [`${ABSENCE_NOTICE_PREFIX}${d.absenceNotice}`, ``] : []),
    `La place t'est réservée en attendant la réponse, que tu recevras par email.`,
    ``,
    `Pour suivre ou annuler ta demande :`,
    editUrl,
    ``,
    ...sign.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} !</h2>
    <p style="margin:0 0 1.25em;color:#555">Ta demande pour <strong>${escapeHtml(d.eventTitle)}</strong> est bien reçue. ${many ? "Ces créneaux sont" : "Ce créneau est"} <strong>sur validation</strong> : ce n'est pas encore une inscription confirmée.</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px">
      ${d.shifts.map((s) => `
        <div style="padding:6px 0;border-bottom:1px solid #e5e7eb">
          <strong style="color:#111">${escapeHtml(s.label)}</strong>
          <span style="color:#666;font-size:0.9em"> · ${escapeHtml(s.date)} · ${escapeHtml(clockTime(s.startTime))}–${escapeHtml(clockTime(s.endTime))}</span>
        </div>`).join("")}
    </div>${d.absenceNotice ? `
    ${absenceNoticeHtml(d.absenceNotice)}` : ""}
    <p style="color:#555;margin-top:1em">La place t'est réservée en attendant la réponse, que tu recevras par email.</p>
    <p style="margin-top:1.5em">${btn(editUrl, "Suivre ma demande")}</p>
    ${sign.html}
  `, `Demande reçue : tu auras la réponse par email.`)

  return { subject, html, text }
}

export function renderRegistrationRefused(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    shiftLabel: string
    note?: string | null
    orgSlug: string
    eventSlug: string
    organizationName?: string
  }
  const eventUrl = eventPublicUrl(d.orgSlug, d.eventSlug)
  const sign = signature(d, "Merci pour ton envie de donner un coup de main !")
  const firstName = d.volunteerName.split(" ")[0]
  const note = d.note?.trim()
  const subject = `Ta demande pour ${d.eventTitle}`

  // No reason unless the organizer wrote one (#484).
  const text = [
    `Hello ${firstName},`,
    ``,
    `Merci pour ta demande pour le créneau "${d.shiftLabel}" de ${d.eventTitle}. Elle n'a pas pu être retenue cette fois-ci.`,
    ...(note ? [``, `Un mot pour toi :`, note] : []),
    ``,
    `D'autres créneaux sont peut-être ouverts :`,
    eventUrl,
    ``,
    ...sign.text,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)},</h2>
    <p style="color:#555">Merci pour ta demande pour le créneau <strong>${escapeHtml(d.shiftLabel)}</strong> de <strong>${escapeHtml(d.eventTitle)}</strong>. Elle n'a pas pu être retenue cette fois-ci.</p>
    ${note ? `<div style="background:#f9fafb;border-radius:8px;padding:14px 16px;margin-top:1em;font-size:0.9em;color:#333;white-space:pre-wrap"><strong>Un mot pour toi :</strong><br>${escapeHtml(note)}</div>` : ""}
    <p style="color:#555;margin-top:1em">D'autres créneaux sont peut-être ouverts :</p>
    <p style="margin-top:1.5em">${btn(eventUrl, "Voir les créneaux")}</p>
    ${sign.html}
  `, `Ta demande n'a pas pu être retenue cette fois-ci.`)

  return { subject, html, text }
}


// ── Retrait par l'organisation ───────────────────────────────────────────────

/**
 * The organization removed the volunteer from one or more shifts (« Retirer de leur créneau »,
 * #703): one email per person, listing every shift removed at once. `editToken` is the link of a
 * registration still live on the event, if any: the cancelled one no longer opens the personal
 * page, so without another one the email points to the event's public page instead.
 */
export function renderRegistrationRemoved(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    orgSlug: string
    eventSlug: string
    shifts: { roleName: string; label?: string | null; date: string; startTime: string; endTime: string }[]
    editToken?: string | null
    /** The organisation-wide link (#1429, lot B): it still opens the member's other registrations. */
    orgToken?: string
    organizationName?: string
  }
  const firstName = d.volunteerName.split(" ")[0]
  const lines = d.shifts.map((s) => spokenShift(s))
  const several = lines.length > 1
  const intro = `Ton inscription ${several ? "à ces créneaux" : "à ce créneau"} pour ${d.eventTitle} a été annulée par ${teamName(d)} :`
  const org = orgLinkInEmail(d)
  const linkUrl = org?.url ?? (d.editToken ? myPageUrl(d.orgSlug, d.editToken) : eventPublicUrl(d.orgSlug, d.eventSlug))
  const next = org
    ? "Tes autres inscriptions sont toujours là. Tu peux les voir ou les gérer ici :"
    : d.editToken
      ? "Tes autres inscriptions sont toujours là. Ton lien personnel pour les voir ou les gérer :"
      : "D'autres créneaux sont peut-être encore ouverts :"
  const subject = `Inscription annulée : ${d.eventTitle}`

  const text = [
    `Hello ${firstName},`,
    ``,
    intro,
    ...lines.map((l) => `- ${l}`),
    ``,
    next,
    linkUrl,
    ...(org ? [org.scope] : []),
    ``,
    `Merci pour ton engagement !`,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)},</h2>
    <p style="color:#555">Ton inscription ${several ? "à ces créneaux" : "à ce créneau"} pour <strong>${escapeHtml(d.eventTitle)}</strong> a été annulée par ${escapeHtml(teamName(d))} :</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>
    <p style="color:#555">${escapeHtml(next)}</p>
    <p style="margin-top:1.5em">${btn(linkUrl, org ? ORG_LINK_BUTTON_LABEL : d.editToken ? "Gérer mes inscriptions" : "Voir les créneaux")}</p>${org ? orgLinkScopeHtml(org) : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">Merci pour ton engagement !</p>
  `, several ? `${lines.length} créneaux annulés pour ${d.eventTitle}.` : `Créneau annulé : ${lines[0] ?? d.eventTitle}.`)

  return { subject, html, text }
}

// ── Retrait fait par le bénévole depuis son lien ─────────────────────────────

type WithdrawnShift = { roleName: string; label?: string | null; date: string; startTime: string; endTime: string }
type Withdrawn = { what: string; when: string; shift: WithdrawnShift }

/**
 * The volunteer cancelled, left a waitlist, refused an offered place or withdrew a request from
 * their personal link (#809): what changed and when, and what to do if it wasn't them. Sent with
 * the organisation's reply-to: answering reaches the organisers. No link: the one that was used
 * may be in someone else's hands, and the organisers can put things back.
 * Grouped per event (#1190, src/lib/withdrawal-confirmation.ts): one withdrawal reads as before;
 * several are listed, oldest first, each with what was done, when, and the shift.
 */
export function renderRegistrationWithdrawn(p: NotificationPayload): RenderedEmail {
  const data = p.data as Record<string, unknown>
  const items = digestItems<Withdrawn>(data)
  const base = data as { volunteerName: string; eventTitle: string; organizationName?: string }
  const firstName = base.volunteerName.split(" ")[0]
  const notYou = `Ce n'était pas toi ? Réponds à cet email pour prévenir ${teamName(base)}.`

  if (items.length <= 1) {
    const d = items[0]
    const line = spokenShift(d.shift)
    const subject = `${d.what} : ${base.eventTitle}`
    const text = [
      `Hello ${firstName},`,
      ``,
      `${d.what}, ${d.when}, depuis ton lien personnel :`,
      `- ${base.eventTitle}, ${line}`,
      ``,
      notYou,
    ].join("\n")

    const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)},</h2>
    <p style="color:#555">${escapeHtml(d.what)}, ${escapeHtml(d.when)}, depuis ton lien personnel :</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em"><li><strong>${escapeHtml(base.eventTitle)}</strong>, ${escapeHtml(line)}</li></ul>
    <p style="color:#555">${escapeHtml(notYou)}</p>
  `, `${d.what} : ${base.eventTitle}.`)

    return { subject, html, text }
  }

  const subject = `${items.length} retraits effectués depuis ton lien personnel : ${base.eventTitle}`
  const lines = items.map((d) => ({ head: `${d.what}, ${d.when}`, shift: spokenShift(d.shift) }))
  const text = [
    `Hello ${firstName},`,
    ``,
    `${items.length} retraits effectués depuis ton lien personnel pour ${base.eventTitle} :`,
    ...lines.map((l) => `- ${l.head} : ${l.shift}`),
    ``,
    notYou,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)},</h2>
    <p style="color:#555">${items.length} retraits effectués depuis ton lien personnel pour <strong>${escapeHtml(base.eventTitle)}</strong> :</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em">${lines.map((l) => `<li style="margin:0.25em 0">${escapeHtml(l.head)} : ${escapeHtml(l.shift)}</li>`).join("")}</ul>
    <p style="color:#555">${escapeHtml(notYou)}</p>
  `, `${items.length} retraits effectués depuis ton lien personnel : ${base.eventTitle}.`)

  return { subject, html, text }
}

/**
 * An organiser put back a cancelled place or request (#809). Always sent: the volunteer must know
 * they hold the place again. The link opens their page, with this registration on it.
 */
export function renderRegistrationRestored(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    orgSlug: string
    status: "active" | "requested"
    shift: { roleName: string; label?: string | null; date: string; startTime: string; endTime: string }
    editToken: string
    newLink?: boolean
    orgToken?: string
    organizationName?: string
  }
  const firstName = d.volunteerName.split(" ")[0]
  const line = spokenShift(d.shift)
  const renewed = "Ton lien personnel a été renouvelé : l'ancien ne fonctionne plus. Utilise maintenant celui de cet email."
  const what = d.status === "requested"
    ? `Ta demande d'inscription pour ${d.eventTitle} a été rétablie par ${teamName(d)}. Elle attend une réponse :`
    : `Ton inscription pour ${d.eventTitle} a été rétablie par ${teamName(d)} :`
  const org = orgLinkInEmail(d)
  const linkUrl = org?.url ?? myPageUrl(d.orgSlug, d.editToken)
  const subject = `${d.status === "requested" ? "Demande rétablie" : "Inscription rétablie"} : ${d.eventTitle}`
  const unwanted = org
    ? "Tu ne veux plus de ce créneau ? Annule-le depuis ta page « Mes inscriptions », ou réponds à cet email."
    : "Tu ne veux plus de ce créneau ? Annule-le depuis ton lien personnel, ou réponds à cet email."

  const text = [
    `Hello ${firstName},`,
    ``,
    what,
    `- ${line}`,
    ``,
    ...(d.newLink ? [renewed, ``] : []),
    org ? "Ta page « Mes inscriptions » :" : "Ton lien personnel pour gérer tes inscriptions :",
    linkUrl,
    ...(org ? [org.scope] : []),
    ``,
    unwanted,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)},</h2>
    <p style="color:#555">${escapeHtml(what)}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em"><li>${escapeHtml(line)}</li></ul>
    ${d.newLink ? `<p style="color:#555"><strong>${escapeHtml(renewed)}</strong></p>` : ""}
    <p style="margin-top:1.5em">${btn(linkUrl, org ? ORG_LINK_BUTTON_LABEL : "Gérer mes inscriptions")}</p>${org ? orgLinkScopeHtml(org) : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${escapeHtml(unwanted)}</p>
  `, `${d.status === "requested" ? "Demande rétablie" : "Inscription rétablie"} : ${line}.`)

  return { subject, html, text }
}

// ── Inscription ajoutée par l'organisation ──────────────────────────────────

/**
 * An organizer placed the volunteer by hand (#916): who did it, every shift added, and the personal
 * link to check, change or withdraw. Always sent when the person has an email (see
 * src/lib/manual-add-notice.ts for the three cases that skip it), grouped per person and event
 * (src/lib/notifications/added-by-organizer.ts), so they keep one written trace.
 */
export function renderRegistrationAddedByOrganizer(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    orgSlug: string
    organizationName: string
    /** The organizer's name, or null when unknown (a platform operator acting for the org). */
    organizerName: string | null
    /** Every shift added and still held, read when the email leaves (added-by-organizer.ts). */
    shifts: { roleName: string; label?: string | null; date: string; startTime: string; endTime: string; duringAbsence?: boolean }[]
    editToken: string
    orgToken?: string
  }
  const firstName = d.volunteerName.split(" ")[0]
  // A date during the person's declared absence (#1923): marked, and said once below the list.
  const lines = d.shifts.map((s) => `${spokenShift(s)}${s.duringAbsence ? " (pendant ton absence)" : ""}`)
  const duringAbsence = d.shifts.some((s) => s.duringAbsence)
  const absenceNote = duringAbsence
    ? d.shifts.length > 1
      ? "Une absence est notée pour toi aux dates marquées. Si tu ne peux pas venir, annule ces créneaux ou réponds à cet email."
      : "Une absence est notée pour toi ce jour-là. Si tu ne peux pas venir, annule ce créneau ou réponds à cet email."
    : null
  const several = lines.length > 1
  const where = several ? `, sur ${lines.length} créneaux,` : ""
  const who = d.organizerName ? `${d.organizerName} (${teamName(d)})` : teamName(d)
  const what = `Tu as été inscrit·e à ${d.eventTitle}${where} par ${who} :`
  const org = orgLinkInEmail(d)
  const linkUrl = org?.url ?? myPageUrl(d.orgSlug, d.editToken)
  const subject = `Tu es inscrit·e : ${d.eventTitle}`
  const unwanted = several
    ? org
      ? "Un créneau ne te convient pas ? Annule-le depuis ta page « Mes inscriptions », ou réponds à cet email."
      : "Un créneau ne te convient pas ? Annule-le depuis ton lien personnel, ou réponds à cet email."
    : org
      ? "Ce créneau ne te convient pas ? Annule-le depuis ta page « Mes inscriptions », ou réponds à cet email."
      : "Ce créneau ne te convient pas ? Annule-le depuis ton lien personnel, ou réponds à cet email."

  const text = [
    `Hello ${firstName},`,
    ``,
    what,
    ...lines.map((l) => `- ${l}`),
    ...(absenceNote ? [``, absenceNote] : []),
    ``,
    org ? "Ta page « Mes inscriptions » :" : "Ton lien personnel pour gérer tes inscriptions :",
    linkUrl,
    ...(org ? [org.scope] : []),
    ``,
    unwanted,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)},</h2>
    <p style="color:#555">${escapeHtml(what)}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join("")}</ul>${absenceNote ? `
    <p style="color:#333">${escapeHtml(absenceNote)}</p>` : ""}
    <p style="margin-top:1.5em">${btn(linkUrl, org ? ORG_LINK_BUTTON_LABEL : "Gérer mes inscriptions")}</p>${org ? orgLinkScopeHtml(org) : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${escapeHtml(unwanted)}</p>
  `, several ? `Inscrit·e sur ${lines.length} créneaux : ${d.eventTitle}.` : `Inscrit·e : ${lines[0] ?? d.eventTitle}.`)

  return { subject, html, text }
}

// ── Notif modification d'un shift ────────────────────────────────────────────

export function renderShiftModified(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    shiftLabel: string
    oldDate: string
    newDate: string
    oldStart: string
    newStart: string
    oldEnd: string
    newEnd: string
    editToken: string
    orgSlug?: string
    orgToken?: string
    organizationName?: string
  }
  const org = orgLinkInEmail(d)
  const editUrl = org?.url ?? myPageUrl(d.orgSlug, d.editToken)
  const firstName = d.volunteerName.split(" ")[0]
  const subject = `Info : changement d'horaire — ${d.eventTitle}`

  const text = [
    `Hello ${firstName} !`,
    ``,
    `Petite info : le créneau "${d.shiftLabel}" pour ${d.eventTitle} a changé d'horaire.`,
    ``,
    `Avant  : ${d.oldDate} · ${d.oldStart}–${d.oldEnd}`,
    `Nouveau : ${d.newDate} · ${d.newStart}–${d.newEnd}`,
    ``,
    `Si ces nouveaux horaires ne te conviennent pas, tu peux gérer ton inscription ici :`,
    editUrl,
    ...(org ? [org.scope] : []),
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} !</h2>
    <p style="color:#555">Petite info : le créneau <strong>${escapeHtml(d.shiftLabel)}</strong> pour <strong>${escapeHtml(d.eventTitle)}</strong> a changé d'horaire.</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px;margin:1em 0">
      <div style="color:#666;text-decoration:line-through;font-size:0.9em">${escapeHtml(d.oldDate)} · ${escapeHtml(d.oldStart)}–${escapeHtml(d.oldEnd)}</div>
      <div style="font-weight:600;margin-top:4px">→ ${escapeHtml(d.newDate)} · ${escapeHtml(d.newStart)}–${escapeHtml(d.newEnd)}</div>
    </div>
    <p style="color:#555;font-size:0.9em">Si ces nouveaux horaires ne te conviennent pas, tu peux gérer ton inscription ci-dessous.</p>
    <p style="margin-top:1.5em">${btn(editUrl, org ? ORG_LINK_BUTTON_LABEL : "Gérer mes inscriptions")}</p>${org ? orgLinkScopeHtml(org) : ""}
  `, `Nouvel horaire : ${d.newDate} · ${d.newStart}–${d.newEnd} (était ${d.oldStart}–${d.oldEnd})`)

  return { subject, html, text }
}

// ── Notif annulation d'un shift ──────────────────────────────────────────────

export function renderShiftCancelled(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    orgSlug: string
    eventSlug: string
    shiftLabel: string
    shiftDate: string
  }
  const eventUrl = eventPublicUrl(d.orgSlug, d.eventSlug)
  const firstName = d.volunteerName.split(" ")[0]
  const subject = `Info : créneau annulé — ${d.eventTitle}`

  const text = [
    `Hello ${firstName} !`,
    ``,
    `Le créneau "${d.shiftLabel}" du ${d.shiftDate} pour ${d.eventTitle} a malheureusement été annulé.`,
    ``,
    `D'autres créneaux sont peut-être disponibles, jette un œil ici :`,
    eventUrl,
    ``,
    `Merci pour ta compréhension et toutes nos excuses pour la gêne occasionnée !`,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} !</h2>
    <p style="color:#555">Le créneau <strong>${escapeHtml(d.shiftLabel)}</strong> du ${escapeHtml(d.shiftDate)} pour <strong>${escapeHtml(d.eventTitle)}</strong> a malheureusement été annulé.</p>
    <p style="color:#555">D'autres créneaux sont peut-être disponibles, jette un œil ici :</p>
    <p style="margin-top:1.5em">${btn(eventUrl, "Voir les créneaux disponibles")}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">Merci pour ta compréhension et toutes nos excuses pour la gêne occasionnée !</p>
  `, `Toutes nos excuses — d'autres créneaux restent peut-être disponibles.`)

  return { subject, html, text }
}

// ── Renvoi du lien de gestion ─────────────────────────────────────────────────

export function renderRegistrationLinkResend(p: NotificationPayload): RenderedEmail {
  const { volunteerName, eventTitle, orgSlug, editToken, notRecorded } = p.data as {
    volunteerName: string
    eventTitle: string
    orgSlug?: string
    /** Absent from a notice when the volunteer holds no live registration on the event. */
    editToken?: string | null
    /**
     * A sign-up without proof of the address that the owner's own registrations stopped (AUTHZ-01):
     * the form answered as usual, this email says what was not recorded and why.
     */
    notRecorded?: { reason: string }
  }
  const editUrl = editToken ? myPageUrl(orgSlug, editToken) : null
  const firstName = volunteerName.split(" ")[0]
  if (notRecorded) return renderNotRecorded({ firstName, eventTitle, reason: notRecorded.reason, editUrl })
  const subject = `Ton lien pour gérer tes inscriptions — ${eventTitle}`

  const text = [
    `Hello ${firstName} !`,
    ``,
    `Voici ton lien personnel pour gérer tes inscriptions à ${eventTitle} :`,
    editUrl ?? "",
    ``,
    `À très vite !`,
  ].join("\n")

  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} ! 👋</h2>
    <p style="color:#555;margin:0 0 1.25em">Voici ton lien personnel pour gérer tes inscriptions à <strong>${escapeHtml(eventTitle)}</strong>.</p>
    ${editUrl ? `<p style="margin-top:1.5em">${btn(editUrl, "Gérer mes inscriptions")}</p>` : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">À très vite !</p>
  `, `Ton lien pour ${escapeHtml(eventTitle)}`)

  return { subject, html, text }
}

/** The notice of a sign-up not recorded (AUTHZ-01): what, why, and the personal link if any. */
function renderNotRecorded(o: { firstName: string; eventTitle: string; reason: string; editUrl: string | null }): RenderedEmail {
  const subject = `Demande d'inscription non enregistrée — ${o.eventTitle}`
  const lead = `Une demande d'inscription à ${o.eventTitle} a été faite avec ton adresse email. Elle n'a pas été enregistrée : ${o.reason}.`
  const ifYou = o.editUrl
    ? "Si c'était toi, utilise ton lien personnel pour consulter tes inscriptions et choisir d'autres créneaux :"
    : "Si c'était toi, choisis d'autres créneaux sur la page de l'événement."
  const ifNot = "Si ce n'était pas toi, tu n'as rien à faire : cette demande n'a rien changé."
  const text = [`Bonjour ${o.firstName},`, ``, lead, ``, ifYou, ...(o.editUrl ? [o.editUrl] : []), ``, ifNot].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Bonjour ${escapeHtml(o.firstName)},</h2>
    <p style="color:#555;margin:0 0 1em">Une demande d'inscription à <strong>${escapeHtml(o.eventTitle)}</strong> a été faite avec ton adresse email. Elle n'a pas été enregistrée : ${escapeHtml(o.reason)}.</p>
    <p style="color:#555;margin:0 0 1em">${escapeHtml(ifYou)}</p>
    ${o.editUrl ? `<p style="margin-top:1em">${btn(o.editUrl, "Gérer mes inscriptions")}</p>` : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${escapeHtml(ifNot)}</p>
  `, `Demande d'inscription non enregistrée pour ${escapeHtml(o.eventTitle)}`)
  return { subject, html, text }
}

// ── Confirmation de l'adresse avant de tenir les places (#1253) ──────────────

export function renderSignupEmailConfirmation(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    confirmUrl: string
    expiresAt: string
    shifts: { label: string; roleName?: string; date: string; startTime: string; endTime: string; waitlist?: boolean; requiresApproval?: boolean }[]
  }
  const firstName = d.volunteerName.split(" ")[0]
  const subject = `Confirme ton inscription — ${d.eventTitle}`
  const line = (s: (typeof d.shifts)[number]) =>
    `${s.label} · ${s.date} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}${s.waitlist ? " (liste d'attente à confirmer)" : s.requiresApproval ? " (demande à valider)" : ""}`
  const text = [
    `Hello ${firstName} !`,
    ``,
    `Nous avons bien reçu ta demande pour ${d.eventTitle}. Ouvre ce lien et clique sur « Confirmer mon inscription » : c'est ce clic qui enregistre tes créneaux.`,
    d.confirmUrl,
    ``,
    `Tes créneaux :`,
    ...d.shifts.map((s) => `  • ${line(s)}`),
    ``,
    `Tes places sont réservées jusqu'au ${d.expiresAt}. Passé ce délai, elles redeviendront disponibles.`,
    ...(d.shifts.some((s) => s.waitlist) ? [``, `Les créneaux complets ne réservent rien avant ta confirmation : tu entreras en liste d'attente à ce moment-là.`] : []),
  ].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.25em">Hello ${escapeHtml(firstName)} ! ✉️</h2>
    <p style="margin:0 0 1em;color:#555">Nous avons bien reçu ta demande pour <strong>${escapeHtml(d.eventTitle)}</strong>. Ouvre ce lien et clique sur « Confirmer mon inscription » : c'est ce clic qui enregistre tes créneaux.</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px;line-height:1.9">
      ${d.shifts.map((s) => `<div>📅 ${escapeHtml(line(s))}</div>`).join("")}
    </div>
    <p style="margin-top:1.5em">${btn(d.confirmUrl, "Confirmer mon inscription")}</p>
    <p style="color:#b91c1c;font-size:0.85em;margin-top:1em">⏱ Tes places sont réservées jusqu'au <strong>${escapeHtml(d.expiresAt)}</strong>. Passé ce délai, elles redeviendront disponibles.</p>
    ${d.shifts.some((s) => s.waitlist) ? `<p style="color:#555;font-size:0.9em">Les créneaux complets ne réservent rien avant ta confirmation : tu entreras en liste d'attente à ce moment-là.</p>` : ""}
  `, `Un email pour confirmer ton inscription — places réservées jusqu'au ${d.expiresAt}.`)
  return { subject, html, text }
}
