// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { NotificationPayload } from "../types"
import { digestItems } from "../digest-items"
import type { AnswerChangeItem } from "../../answer-changes"
import { escapeHtml, btn, wrap, adminQuestionsUrl, leaderPageUrl, type RenderedEmail } from "./shared"
import { organiserSay, type OrganiserSay } from "./organiser-words"
import { emailTexts } from "./texts"

const changeLine = (say: OrganiserSay, c: AnswerChangeItem["changes"][number]) => {
  const value = (answer: string | null) => (answer ? say("answers.value", { answer }) : say("answers.none"))
  return say("answers.change", { question: c.label, from: value(c.from), to: value(c.to) })
}

/** One person: their changes alone. Several: each person's name above theirs. */
function changesText(say: OrganiserSay, items: AnswerChangeItem[]): string[] {
  const lines = (i: AnswerChangeItem) => i.changes.map((c) => `- ${changeLine(say, c).text}`)
  return items.length === 1 ? [...lines(items[0]), ``] : items.flatMap((i) => [say("answers.person", { name: i.volunteerName }).text, ...lines(i), ``])
}

function changesHtml(say: OrganiserSay, items: AnswerChangeItem[]): string {
  const list = (i: AnswerChangeItem) => `<ul style="color:#333;padding-left:1.25em;margin:0.25em 0 0.75em">${i.changes.map((c) => `<li style="margin:0.3em 0">${changeLine(say, c).html}</li>`).join("")}</ul>`
  return items.length === 1 ? list(items[0]) : items.map((i) => `<p style="margin:0.75em 0 0"><strong>${escapeHtml(i.volunteerName)}</strong></p>${list(i)}`).join("")
}

/** « Réponse modifiée — Festival »: `about` is the event, or the poste for its leader. */
const subjectOf = (say: OrganiserSay, items: AnswerChangeItem[], about: string) =>
  items.length === 1 ? say("answers.subject", { count: items[0].changes.length, event: about }).text : say("answers.subjectMany", { count: items.length, event: about }).text

/**
 * A volunteer changed their answers from the personal page (#984): one email per event and
 * organiser, grouped like withdrawals (#869). Each volunteer is one line per question, from the
 * answer before their first change to the one after their last.
 */
export function renderAnswersChanged(p: NotificationPayload): RenderedEmail {
  const data = p.data as Record<string, unknown>
  const items = digestItems<AnswerChangeItem>(data).filter((i) => i?.changes?.length)
  const eventId = String(data.eventId)
  const eventTitle = String(data.eventTitle)
  const url = adminQuestionsUrl(eventId)
  const texts = emailTexts(p)
  const say = organiserSay(texts)
  const one = items.length === 1
  const heading = one
    ? say("answers.one", { name: items[0].volunteerName, count: items[0].changes.length, event: eventTitle })
    : say("answers.many", { count: items.length, event: eventTitle })
  const footer = say("answers.footer")

  const text = [heading.text, ``, ...changesText(say, items), footer.text, ``, say("answers.summaryText").text, url].join("\n")
  const html = wrap(`
    <p>${heading.html}</p>
    ${changesHtml(say, items)}
    <p style="color:#555">${footer.html}</p>
    <p style="margin-top:1.25em">${btn(url, say("answers.summary").html)}</p>
  `, heading.text, texts.locale)

  return { subject: subjectOf(say, items, eventTitle), html, text }
}

/**
 * The same changes for a sector leader (#984, part 3): the questions attached to the poste they
 * lead, which the organisers route to them. Their personal link, as in a withdrawal email (#559):
 * they have no account. The volunteer is not necessarily on their poste, so the email itself
 * carries the answer; the link shows who is signed up on the poste.
 */
export function renderSectorLeaderAnswersChanged(p: NotificationPayload): RenderedEmail {
  const data = p.data as Record<string, unknown>
  const items = digestItems<AnswerChangeItem>(data).filter((i) => i?.changes?.length)
  const roleName = String(data.roleName)
  const eventTitle = String(data.eventTitle)
  const url = leaderPageUrl(data.orgSlug ? String(data.orgSlug) : undefined, String(data.token))
  const texts = emailTexts(p)
  const say = organiserSay(texts)
  const sayLeader = texts.of("leaderEmails")
  const one = items.length === 1
  const hello = texts.say("emails.bonjour", { firstName: String(data.leaderName ?? "").split(" ")[0] })
  const values = { role: roleName, event: eventTitle }
  const heading = one
    ? sayLeader("answers.one", { ...values, name: items[0].volunteerName, count: items[0].changes.length })
    : sayLeader("answers.many", { ...values, count: items.length })
  const footer = sayLeader("answers.footer")

  const text = [hello.text, ``, heading.text, ``, ...changesText(say, items), footer.text, ``, sayLeader("answers.seeText").text, url].join("\n")
  const html = wrap(`
    <h2 style="margin:0 0 0.5em">${hello.html}</h2>
    <p>${heading.html}</p>
    ${changesHtml(say, items)}
    <p style="color:#555">${footer.html}</p>
    <p style="margin-top:1.25em">${btn(url, sayLeader("answers.see").html)}</p>
  `, heading.text, texts.locale)

  return { subject: subjectOf(say, items, roleName), html, text }
}
