// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Volunteer registration lifecycle: confirmation, request on approval and its refusal,
 * cancellation, removal from a shift by the organization, change or cancellation of a shift,
 * personal link resent. Their texts are in the catalogue (messages/<language>/registration-emails.json
 * and emails.json); `say` gives each one for the text and the HTML.
 */

import frEmails from "../../../../messages/fr/emails/registration-emails.json"
import type { InEachLanguage } from "@/i18n/locales"
import enEmails from "../../../../messages/en/emails/registration-emails.json"
import { confirmationVariables, fillVariables } from "../../message-variables"
import { renderMarkdownWithVariables } from "../../markdown"
import { dayInSentence } from "@/i18n/format"
import type { NotificationPayload } from "../types"
import { digestItems } from "../digest-items"
import { eventPublicUrl } from "@/lib/urls"
import { clockTime } from "../../gantt-utils"
import { shiftInfoText, withReadBeforeOnce, type ShiftInfo } from "../../shift-info"
import { myPageUrl, docUrl, escapeHtml, shiftInfoHtml, btn, wrap, signature, type RenderedEmail } from "./shared"
import { emailTexts, type Said } from "./texts"
import { SECTION_DOC_LINKS } from "@/lib/help-links"
import { signupAbsenceTexts } from "@/lib/signup-absence-texts"
import type { SignupAbsence } from "@/lib/volunteer-absence-copy"

/** « samedi 10 octobre » from the « 10/10/2026 » the senders format, for {date} mid-sentence; as given otherwise. */
function spokenDay(date: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date)
  if (!m) return date
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`
  return dayInSentence(iso)
}

// ── Inscription confirmée ────────────────────────────────────────────────────

/** `absenceNotice`: the French sentence of an email queued before the reminder was written on delivery (#648). */
export type AbsenceReminder = { absence?: SignupAbsence | null; absenceNotice?: string }

/** The reminder in one paragraph, in the recipient's language; null when no day is concerned. */
export function absenceReminder(d: AbsenceReminder, { say, own, team, locale }: ReturnType<typeof emailTexts>): Said | null {
  if (d.absence) {
    const { organizationName } = d.absence
    const text = signupAbsenceTexts(d.absence, (key, values) => say(`signupAbsence.${key}`, values).text, locale, team(organizationName).text).join(" ")
    return say("emails.absence", { notice: text })
  }
  return d.absenceNotice ? say("emails.absence", { notice: own(d.absenceNotice) }) : null
}

/** The reminder of a sign-up during an absence (#1923): text first, the colour only adds to it. `notice` is HTML. */
export function absenceNoticeHtml(notice: string): string {
  return `<p style="background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:12px 14px;margin-top:1em;color:#78350f;font-size:0.9em">${notice}</p>`
}

const H2 = (hello: string) => `<h2 style="margin:0 0 0.25em">${hello}</h2>`

const EMAILS: InEachLanguage<Pick<typeof frEmails, "confirmed">> = { fr: frEmails, en: enEmails }
/**
 * The thanks that used to be filled in for every new event: nobody wrote it, and the email already
 * says its own. An event that still has it, untouched, sends the email without it.
 */
const isFormerDefault = (message?: string): boolean => Object.values(EMAILS).some((texts) => texts.confirmed.formerDefault === message?.trim())

export function renderConfirmation(p: NotificationPayload): RenderedEmail {
  const { volunteerName, eventTitle, shifts, editToken, orgSlug, confirmationMessage, cancelNotice, orgToken, organizationName } = p.data as {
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
  }
  const texts = emailTexts(p)
  const { locale, say, own, orgLink, shiftInfo } = texts
  const org = orgLink({ orgToken, orgSlug, organizationName })
  const editUrl = org?.url ?? myPageUrl(orgSlug, editToken)
  const firstName = volunteerName.split(" ")[0]
  // One link per page, even when several confirmed shifts are on the same poste (#1324).
  const shiftsWithPages = withReadBeforeOnce(shifts)
  // The organizer's message may use {prénom}, {créneau}, {date}, {heure}: filled here as on the
  // confirmation page and the personal page, never sent raw. The text part substitutes plainly;
  // the HTML part parses the organizer's Markdown first and inserts the values as literal text,
  // so a first name can never become a link (#1046).
  const vars = confirmationVariables(firstName, shifts[0] && { label: shifts[0].label, day: spokenDay(shifts[0].date), startTime: shifts[0].startTime })
  const written = isFormerDefault(confirmationMessage) ? undefined : confirmationMessage
  const message = written ? fillVariables(written, vars) : undefined
  const messageHtml = written ? renderMarkdownWithVariables(written, vars) : undefined
  // What the personal page is for (#1096): the guide's page, a text link under the button.
  const guideUrl = docUrl(SECTION_DOC_LINKS.benevole.personalPage)
  const event = { eventTitle: own(eventTitle) }
  const hello = say("emails.hello", { firstName })
  const lead = say("registrationEmails.confirmed.lead", event)
  const absence = absenceReminder(p.data as AbsenceReminder, texts)
  const thanks = say("registrationEmails.confirmed.thanks")

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    say("registrationEmails.confirmed.shifts").text,
    ...shiftsWithPages.flatMap((s) => [`  • ${s.label} · ${s.date} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}`, ...shiftInfoText(s, shiftInfo).map((l) => `      ${l}`)]),
    ``,
    ...(absence ? [absence.text, ``] : []),
    ...(message ? [message, ``] : []),
    say("registrationEmails.confirmed.manage").text,
    editUrl,
    ...(org ? [org.scope] : []),
    ...(cancelNotice ? [cancelNotice] : []),
    ``,
    say("registrationEmails.confirmed.guideText").text,
    guideUrl,
    ``,
    thanks.text,
  ].join("\n")

  const html = wrap(`
    ${H2(`${hello.html} 🎉`)}
    <p style="margin:0 0 1.25em;color:#555">${lead.html}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px">
      ${shiftsWithPages.map((s) => `
        <div style="padding:6px 0;border-bottom:1px solid #e5e7eb">
          <strong style="color:#111">${own(s.label).html}</strong>
          <span style="color:#666;font-size:0.9em"> · ${escapeHtml(s.date)} · ${escapeHtml(clockTime(s.startTime))}–${escapeHtml(clockTime(s.endTime))}</span>
          ${shiftInfoHtml(s, shiftInfo)}
        </div>`).join("")}
    </div>${absence ? `
    ${absenceNoticeHtml(absence.html)}` : ""}
    ${messageHtml ? `<div style="background:#eff6ff;border-radius:8px;padding:14px 16px;margin-top:1em;font-size:0.9em;color:#1e40af;">${messageHtml}</div>` : ""}
    <p style="margin-top:1.5em">${btn(editUrl, say(org ? "emails.mySignups" : "emails.manage").html)}</p>${org?.scopeHtml ?? ""}${cancelNotice ? `
    <p style="color:#555;font-size:0.9em">${own(cancelNotice).html}</p>` : ""}
    <p style="color:#555;font-size:0.9em"><a href="${guideUrl}" style="color:#1d4ed8;text-decoration:underline">${say("registrationEmails.confirmed.guide").html}</a></p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">${thanks.html} 🙌</p>
  `, say("registrationEmails.confirmed.preheader", { count: shifts.length }).text, locale)

  return { subject: say("registrationEmails.confirmed.subject", event).text, html, text }
}

// ── Demande d'inscription (créneau sur validation, #484) ────────────────────

export function renderRegistrationRequested(p: NotificationPayload): RenderedEmail {
  const d = p.data as {
    volunteerName: string
    eventTitle: string
    shifts: { label: string; date: string; startTime: string; endTime: string }[]
    editToken: string
    orgSlug?: string
    organizationName?: string
  }
  const texts = emailTexts(p)
  const { locale, say, own } = texts
  const editUrl = myPageUrl(d.orgSlug, d.editToken)
  const sign = signature(d, say("registrationEmails.requested.thanks").text)
  const event = { eventTitle: own(d.eventTitle) }
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const lead = say("registrationEmails.requested.lead", { ...event, count: d.shifts.length })
  const absence = absenceReminder(p.data as AbsenceReminder, texts)
  const held = say("registrationEmails.requested.held")

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    ...d.shifts.map((s) => `  • ${s.label} · ${s.date} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}`),
    ``,
    ...(absence ? [absence.text, ``] : []),
    held.text,
    ``,
    say("registrationEmails.requested.follow").text,
    editUrl,
    ``,
    ...sign.text,
  ].join("\n")

  const html = wrap(`
    ${H2(hello.html)}
    <p style="margin:0 0 1.25em;color:#555">${lead.html}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px">
      ${d.shifts.map((s) => `
        <div style="padding:6px 0;border-bottom:1px solid #e5e7eb">
          <strong style="color:#111">${own(s.label).html}</strong>
          <span style="color:#666;font-size:0.9em"> · ${escapeHtml(s.date)} · ${escapeHtml(clockTime(s.startTime))}–${escapeHtml(clockTime(s.endTime))}</span>
        </div>`).join("")}
    </div>${absence ? `
    ${absenceNoticeHtml(absence.html)}` : ""}
    <p style="color:#555;margin-top:1em">${held.html}</p>
    <p style="margin-top:1.5em">${btn(editUrl, say("registrationEmails.requested.button").html)}</p>
    ${sign.html}
  `, say("registrationEmails.requested.preheader").text, locale)

  return { subject: say("registrationEmails.requested.subject", event).text, html, text }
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
  const { locale, say, own } = emailTexts(p)
  const eventUrl = eventPublicUrl(d.orgSlug, d.eventSlug)
  const sign = signature(d, say("registrationEmails.refused.thanks").text)
  const event = { eventTitle: own(d.eventTitle) }
  const hello = say("emails.helloComma", { firstName: d.volunteerName.split(" ")[0] })
  const lead = say("registrationEmails.refused.lead", { ...event, shiftLabel: own(d.shiftLabel) })
  const others = say("registrationEmails.refused.others")
  // No reason unless the organizer wrote one (#484).
  const note = d.note?.trim()
  const noteTitle = say("registrationEmails.refused.note")

  const text = [
    hello.text,
    ``,
    lead.text,
    ...(note ? [``, noteTitle.text, note] : []),
    ``,
    others.text,
    eventUrl,
    ``,
    ...sign.text,
  ].join("\n")

  const html = wrap(`
    ${H2(hello.html)}
    <p style="color:#555">${lead.html}</p>
    ${note ? `<div style="background:#f9fafb;border-radius:8px;padding:14px 16px;margin-top:1em;font-size:0.9em;color:#333;white-space:pre-wrap"><strong>${noteTitle.html}</strong><br>${own(note).html}</div>` : ""}
    <p style="color:#555;margin-top:1em">${others.html}</p>
    <p style="margin-top:1.5em">${btn(eventUrl, say("emails.seeShifts").html)}</p>
    ${sign.html}
  `, say("registrationEmails.refused.preheader").text, locale)

  return { subject: say("registrationEmails.refused.subject", event).text, html, text }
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
  const { locale, say, own, team, shift, orgLink } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle) }
  const lines = d.shifts.map(shift)
  const hello = say("emails.helloComma", { firstName: d.volunteerName.split(" ")[0] })
  const lead = say("registrationEmails.removed.lead", { ...event, count: lines.length, team: team(d.organizationName) })
  const org = orgLink(d)
  const linkUrl = org?.url ?? (d.editToken ? myPageUrl(d.orgSlug, d.editToken) : eventPublicUrl(d.orgSlug, d.eventSlug))
  const next = say(org ? "registrationEmails.removed.othersHere" : d.editToken ? "registrationEmails.removed.othersLink" : "registrationEmails.removed.open")
  const thanks = say("registrationEmails.removed.thanks")

  const text = [
    hello.text,
    ``,
    lead.text,
    ...lines.map((l) => `- ${l.text}`),
    ``,
    next.text,
    linkUrl,
    ...(org ? [org.scope] : []),
    ``,
    thanks.text,
  ].join("\n")

  const html = wrap(`
    ${H2(hello.html)}
    <p style="color:#555">${lead.html}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em">${lines.map((l) => `<li>${l.html}</li>`).join("")}</ul>
    <p style="color:#555">${next.html}</p>
    <p style="margin-top:1.5em">${btn(linkUrl, say(org ? "emails.mySignups" : d.editToken ? "emails.manage" : "emails.seeShifts").html)}</p>${org?.scopeHtml ?? ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${thanks.html}</p>
  `, (lines.length > 1
    ? say("registrationEmails.removed.preheaderMany", { ...event, count: lines.length })
    : say("registrationEmails.removed.preheaderOne", { what: lines[0] ?? event.eventTitle })).text, locale)

  return { subject: say("registrationEmails.removed.subject", event).text, html, text }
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
  const { locale, say, own, team, shift } = emailTexts(p)
  const event = { eventTitle: own(base.eventTitle) }
  const hello = say("emails.helloComma", { firstName: base.volunteerName.split(" ")[0] })
  const notYou = say("registrationEmails.withdrawn.notYou", { team: team(base.organizationName) })
  const count = items.length
  const one = count === 1
  const done = items.map((d) => ({ what: own(d.what), when: own(d.when), shift: shift(d.shift) }))
  const lead = one ? say("registrationEmails.withdrawn.lead", { what: done[0].what, when: done[0].when }) : say("registrationEmails.withdrawn.leadMany", { ...event, count })
  const lines = one ? [say("registrationEmails.withdrawn.item", { ...event, shift: done[0].shift })] : done.map((d) => say("registrationEmails.withdrawn.itemMany", d))
  const subject = one ? say("registrationEmails.withdrawn.subject", { ...event, what: done[0].what }) : say("registrationEmails.withdrawn.subjectMany", { ...event, count })
  const preheader = one ? say("registrationEmails.withdrawn.preheader", { ...event, what: done[0].what }) : say("registrationEmails.withdrawn.preheaderMany", { ...event, count })

  const text = [
    hello.text,
    ``,
    lead.text,
    ...lines.map((l) => `- ${l.text}`),
    ``,
    notYou.text,
  ].join("\n")

  const html = wrap(`
    ${H2(hello.html)}
    <p style="color:#555">${lead.html}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em">${lines.map((l) => `<li${one ? "" : ` style="margin:0.25em 0"`}>${l.html}</li>`).join("")}</ul>
    <p style="color:#555">${notYou.html}</p>
  `, preheader.text, locale)

  return { subject: subject.text, html, text }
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
  const { locale, say, own, team, shift, orgLink } = emailTexts(p)
  const request = d.status === "requested"
  const event = { eventTitle: own(d.eventTitle) }
  const line = shift(d.shift)
  const hello = say("emails.helloComma", { firstName: d.volunteerName.split(" ")[0] })
  const what = say(request ? "registrationEmails.restored.leadRequest" : "registrationEmails.restored.lead", { ...event, team: team(d.organizationName) })
  const renewed = d.newLink ? say("registrationEmails.restored.newLink") : null
  const org = orgLink(d)
  const linkUrl = org?.url ?? myPageUrl(d.orgSlug, d.editToken)
  const unwanted = say(org ? "registrationEmails.restored.unwantedPage" : "registrationEmails.restored.unwantedLink")

  const text = [
    hello.text,
    ``,
    what.text,
    `- ${line.text}`,
    ``,
    ...(renewed ? [renewed.text, ``] : []),
    say(org ? "emails.yourPage" : "emails.yourLink").text,
    linkUrl,
    ...(org ? [org.scope] : []),
    ``,
    unwanted.text,
  ].join("\n")

  const html = wrap(`
    ${H2(hello.html)}
    <p style="color:#555">${what.html}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em"><li>${line.html}</li></ul>
    ${renewed ? `<p style="color:#555"><strong>${renewed.html}</strong></p>` : ""}
    <p style="margin-top:1.5em">${btn(linkUrl, say(org ? "emails.mySignups" : "emails.manage").html)}</p>${org?.scopeHtml ?? ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${unwanted.html}</p>
  `, say(request ? "registrationEmails.restored.preheaderRequest" : "registrationEmails.restored.preheader", { shift: line }).text, locale)

  return { subject: say(request ? "registrationEmails.restored.subjectRequest" : "registrationEmails.restored.subject", event).text, html, text }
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
  const { locale, say, own, team, shift, orgLink } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle) }
  const count = d.shifts.length
  // A date during the person's declared absence (#1923): marked, and said once below the list.
  const lines = d.shifts.map((s) => (s.duringAbsence ? say("registrationEmails.added.duringAbsence", { shift: shift(s) }) : shift(s)))
  const absenceNote = d.shifts.some((s) => s.duringAbsence) ? say("registrationEmails.added.absence", { count }) : null
  const association = team(d.organizationName)
  const who: Said = d.organizerName ? { text: `${d.organizerName} (${association.text})`, html: `${escapeHtml(d.organizerName)} (${association.html})` } : association
  const hello = say("emails.helloComma", { firstName: d.volunteerName.split(" ")[0] })
  const what = say("registrationEmails.added.lead", { ...event, count, who })
  const org = orgLink(d)
  const linkUrl = org?.url ?? myPageUrl(d.orgSlug, d.editToken)
  const unwanted = say(org ? "registrationEmails.added.unwantedPage" : "registrationEmails.added.unwantedLink", { count })

  const text = [
    hello.text,
    ``,
    what.text,
    ...lines.map((l) => `- ${l.text}`),
    ...(absenceNote ? [``, absenceNote.text] : []),
    ``,
    say(org ? "emails.yourPage" : "emails.yourLink").text,
    linkUrl,
    ...(org ? [org.scope] : []),
    ``,
    unwanted.text,
  ].join("\n")

  const html = wrap(`
    ${H2(hello.html)}
    <p style="color:#555">${what.html}</p>
    <ul style="color:#333;padding-left:1.25em;margin:0.5em 0 1em">${lines.map((l) => `<li>${l.html}</li>`).join("")}</ul>${absenceNote ? `
    <p style="color:#333">${absenceNote.html}</p>` : ""}
    <p style="margin-top:1.5em">${btn(linkUrl, say(org ? "emails.mySignups" : "emails.manage").html)}</p>${org?.scopeHtml ?? ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${unwanted.html}</p>
  `, (count > 1
    ? say("registrationEmails.added.preheaderMany", { ...event, count })
    : say("registrationEmails.added.preheaderOne", { what: lines[0] ?? event.eventTitle })).text, locale)

  return { subject: say("registrationEmails.added.subject", event).text, html, text }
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
  const { locale, say, own, orgLink } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle) }
  const org = orgLink(d)
  const editUrl = org?.url ?? myPageUrl(d.orgSlug, d.editToken)
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const lead = say("registrationEmails.moved.lead", { ...event, shiftLabel: own(d.shiftLabel) })
  const oldHours = `${d.oldStart}–${d.oldEnd}`
  const before = `${d.oldDate} · ${oldHours}`
  const after = `${d.newDate} · ${d.newStart}–${d.newEnd}`

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    say("registrationEmails.moved.before", { when: before }).text,
    say("registrationEmails.moved.after", { when: after }).text,
    ``,
    say("registrationEmails.moved.manageText").text,
    editUrl,
    ...(org ? [org.scope] : []),
  ].join("\n")

  const html = wrap(`
    ${H2(hello.html)}
    <p style="color:#555">${lead.html}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px;margin:1em 0">
      <div style="color:#666;text-decoration:line-through;font-size:0.9em">${escapeHtml(before)}</div>
      <div style="font-weight:600;margin-top:4px">→ ${escapeHtml(after)}</div>
    </div>
    <p style="color:#555;font-size:0.9em">${say("registrationEmails.moved.manageHtml").html}</p>
    <p style="margin-top:1.5em">${btn(editUrl, say(org ? "emails.mySignups" : "emails.manage").html)}</p>${org?.scopeHtml ?? ""}
  `, say("registrationEmails.moved.preheader", { when: after, oldHours }).text, locale)

  return { subject: say("registrationEmails.moved.subject", event).text, html, text }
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
  const { locale, say, own } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle) }
  const eventUrl = eventPublicUrl(d.orgSlug, d.eventSlug)
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const lead = say("registrationEmails.cancelled.lead", { ...event, shiftLabel: own(d.shiftLabel), date: d.shiftDate })
  const others = say("registrationEmails.cancelled.others")
  const sorry = say("registrationEmails.cancelled.sorry")

  const text = [
    hello.text,
    ``,
    lead.text,
    ``,
    others.text,
    eventUrl,
    ``,
    sorry.text,
  ].join("\n")

  const html = wrap(`
    ${H2(hello.html)}
    <p style="color:#555">${lead.html}</p>
    <p style="color:#555">${others.html}</p>
    <p style="margin-top:1.5em">${btn(eventUrl, say("registrationEmails.cancelled.button").html)}</p>
    <p style="color:#666;font-size:0.85em;margin-top:2em">${sorry.html}</p>
  `, say("registrationEmails.cancelled.preheader").text, locale)

  return { subject: say("registrationEmails.cancelled.subject", event).text, html, text }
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
  const texts = emailTexts(p)
  if (notRecorded) return renderNotRecorded(texts, { firstName, eventTitle, reason: notRecorded.reason, editUrl })
  const { locale, say, own } = texts
  const event = { eventTitle: own(eventTitle) }
  const hello = say("emails.hello", { firstName })
  const soon = say("registrationEmails.link.soon")

  const text = [
    hello.text,
    ``,
    say("registrationEmails.link.leadText", event).text,
    editUrl ?? "",
    ``,
    soon.text,
  ].join("\n")

  const html = wrap(`
    ${H2(`${hello.html} 👋`)}
    <p style="color:#555;margin:0 0 1.25em">${say("registrationEmails.link.leadHtml", event).html}</p>
    ${editUrl ? `<p style="margin-top:1.5em">${btn(editUrl, say("emails.manage").html)}</p>` : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${soon.html}</p>
  `, say("registrationEmails.link.preheader", event).text, locale)

  return { subject: say("registrationEmails.link.subject", event).text, html, text }
}

/** The notice of a sign-up not recorded (AUTHZ-01): what, why, and the personal link if any. */
function renderNotRecorded({ locale, say, own }: ReturnType<typeof emailTexts>, o: { firstName: string; eventTitle: string; reason: string; editUrl: string | null }): RenderedEmail {
  const event = { eventTitle: own(o.eventTitle) }
  const hello = say("emails.bonjour", { firstName: o.firstName })
  const lead = say("registrationEmails.notRecorded.lead", { ...event, reason: own(o.reason) })
  const ifYou = say(o.editUrl ? "registrationEmails.notRecorded.ifYouLink" : "registrationEmails.notRecorded.ifYou")
  const ifNot = say("registrationEmails.notRecorded.ifNot")
  const text = [hello.text, ``, lead.text, ``, ifYou.text, ...(o.editUrl ? [o.editUrl] : []), ``, ifNot.text].join("\n")
  const html = wrap(`
    ${H2(hello.html)}
    <p style="color:#555;margin:0 0 1em">${lead.html}</p>
    <p style="color:#555;margin:0 0 1em">${ifYou.html}</p>
    ${o.editUrl ? `<p style="margin-top:1em">${btn(o.editUrl, say("emails.manage").html)}</p>` : ""}
    <p style="color:#666;font-size:0.85em;margin-top:2em">${ifNot.html}</p>
  `, say("registrationEmails.notRecorded.preheader", event).text, locale)
  return { subject: say("registrationEmails.notRecorded.subject", event).text, html, text }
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
  const { locale, say, own } = emailTexts(p)
  const event = { eventTitle: own(d.eventTitle) }
  const hello = say("emails.hello", { firstName: d.volunteerName.split(" ")[0] })
  const lead = say("registrationEmails.confirmAddress.lead", event)
  const held = say("registrationEmails.confirmAddress.held", { expiresAt: d.expiresAt })
  const full = d.shifts.some((s) => s.waitlist) ? say("registrationEmails.confirmAddress.full") : null
  const lines = d.shifts.map((s) => {
    const when = ` · ${s.date} · ${clockTime(s.startTime)}–${clockTime(s.endTime)}`
    const shift: Said = { text: `${s.label}${when}`, html: `${own(s.label).html}${escapeHtml(when)}` }
    if (s.waitlist) return say("registrationEmails.confirmAddress.toWaitlist", { shift })
    return s.requiresApproval ? say("registrationEmails.confirmAddress.toApprove", { shift }) : shift
  })
  const text = [
    hello.text,
    ``,
    lead.text,
    d.confirmUrl,
    ``,
    say("registrationEmails.confirmAddress.shifts").text,
    ...lines.map((l) => `  • ${l.text}`),
    ``,
    held.text,
    ...(full ? [``, full.text] : []),
  ].join("\n")
  const html = wrap(`
    ${H2(`${hello.html} ✉️`)}
    <p style="margin:0 0 1em;color:#555">${lead.html}</p>
    <div style="background:#f9fafb;border-radius:10px;padding:14px 16px;line-height:1.9">
      ${lines.map((l) => `<div>📅 ${l.html}</div>`).join("")}
    </div>
    <p style="margin-top:1.5em">${btn(d.confirmUrl, say("registrationEmails.confirmAddress.button").html)}</p>
    <p style="color:#b91c1c;font-size:0.85em;margin-top:1em">⏱ ${held.html}</p>
    ${full ? `<p style="color:#555;font-size:0.9em">${full.html}</p>` : ""}
  `, say("registrationEmails.confirmAddress.preheader", { expiresAt: d.expiresAt }).text, locale)
  return { subject: say("registrationEmails.confirmAddress.subject", event).text, html, text }
}
