// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Preview of a library template as the volunteer receives it (#1414): the same renderer as a
 * targeted message, with sample values for the variables, one sample shift and the personal link
 * (or the invitation link for the invited audience). `[à compléter : …]` is wrapped in a `<mark>`
 * in the HTML; the text itself already says what to fill in, so the highlight never relies on
 * colour alone. For the server: it renders with the whole text catalogue (#648), so the page prepares
 * the previews and hands them to the dialog.
 */

import { readerTexts } from "@/i18n/current"
import english from "@/i18n/ready-made/en/message-library.json"
import french from "@/i18n/ready-made/fr/message-library.json"
import { PLACEHOLDER_PART, renderVariables } from "./message-template"
import { libraryTemplates, type LibraryTemplate } from "./message-template-library"
import { renderTargetedMessage } from "./notifications/templates/targeted-message"
import { BASE_URL } from "./notifications/templates/shared"
import { trimEndChars } from "./trim-chars"

/** The rendered HTML with each `[à compléter : …]` visibly marked (inline style: the email iframe has no CSS). */
export function highlightPlaceholders(html: string): string {
  return html.replace(PLACEHOLDER_PART, (match) => `<mark style="background:#fde68a;color:#111827;font-weight:600;padding:0 2px;border-radius:2px">${match}</mark>`)
}

/**
 * The email a volunteer would receive for this library template. `organizationName` is the real
 * one (it signs the email); the rest is sample data, clearly labelled as such in the dialog.
 */
export function renderLibraryPreview(template: LibraryTemplate, organizationName: string, previewBaseUrl = BASE_URL): { subject: string; html: string; text: string } {
  const { samples } = readerTexts({ fr: french, en: english })
  const variables = {
    prénom: samples.firstName,
    événement: samples.event,
    poste: samples.role,
    créneau: samples.shift,
  }
  const invited = template.audience === "invited_without_shift"
  // The sample link is built on the organisation's real host (the page hands it down from the
  // server), so the preview never shows a localhost link in production.
  const base = trimEndChars((previewBaseUrl || BASE_URL), "/")
  const email = renderTargetedMessage({
    kind: "targeted_message",
    recipient: { name: samples.volunteerName },
    data: {
      volunteerName: samples.volunteerName,
      organizationName,
      eventTitle: samples.event,
      subject: renderVariables(template.subject, variables),
      message: renderVariables(template.body, variables),
      // The shifts and the personal link are appended by the renderer; the body never repeats them.
      shifts: invited ? [] : [{ label: samples.role, date: samples.shiftDate, startTime: "18:00", endTime: "22:00" }],
      editToken: invited ? undefined : "apercu",
      signupUrl: invited ? `${base}/inscription?invitation=apercu` : undefined,
    },
  })
  // renderTargetedMessage builds the personal link on BASE_URL; swap in the organisation's base.
  const withBase = (text: string) => (base === BASE_URL ? text : text.split(BASE_URL).join(base))
  return { subject: email.subject, html: highlightPlaceholders(withBase(email.html)), text: withBase(email.text) }
}

/** What the dialog shows of each preview. */
export type LibraryPreviews = Record<string, { subject: string; html: string }>

/** The preview of every library template, by id. */
export function renderLibraryPreviews(organizationName: string, previewBaseUrl?: string): LibraryPreviews {
  return Object.fromEntries(libraryTemplates().map((template) => {
    const { subject, html } = renderLibraryPreview(template, organizationName, previewBaseUrl)
    return [template.id, { subject, html }]
  }))
}
