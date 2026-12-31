/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { ReactNode } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import AnswerSummary from "@/components/admin/AnswerSummary"
import EventLogExplorer from "@/components/admin/EventLogExplorer"
import EventPagesManager from "@/components/admin/EventPagesManager"
import EventReminderRulesForm from "@/components/admin/EventReminderRulesForm"
import GroupLinksManager from "@/components/admin/GroupLinksManager"
import InvitationsManager from "@/components/admin/InvitationsManager"
import QrPrintView from "@/components/admin/QrPrintView"
import QuestionsEditor from "@/components/admin/QuestionsEditor"
import SendReminderButton from "@/components/admin/SendReminderButton"
import TargetedMessageForm from "@/components/admin/TargetedMessageForm"
import ReplayView from "@/components/admin/event-log/ReplayView"
import StoryView from "@/components/admin/event-log/StoryView"
import AssistantDrafts from "@/components/admin/messages/AssistantDrafts"
import MessageHistory from "@/components/admin/messages/MessageHistory"
import ScheduledMessages from "@/components/admin/messages/ScheduledMessages"
import SendBatchList from "@/components/admin/messages/SendBatchList"
import { textsIn } from "../testing"
import { outside, PSEUDO } from "./organiser-texts"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/admin/events/e1/message", useSearchParams: () => new URLSearchParams() }))

// Messages, invitations, links, questions, pages, documents and the event's log (#1981), in the
// pseudo-language: a text without brackets is not in the catalogue.
const names = ["https://x.ch/fete", "Bar", "Alix Roy", "Alix", "Roy", "a@x.ch", "Bob", "mot", "Tri", "Zed"]
const day = new Date("2031-07-04T08:00:00.000Z")
const show = (ui: ReactNode) => render(ui, { wrapper: textsIn(PSEUDO) })
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole("button", { name })[0])

Element.prototype.scrollIntoView = vi.fn()
beforeEach(() => { localStorage.clear(); vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 }))) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const member = { id: "m1", firstName: "Alix", lastName: "Roy", email: "a@x.ch", tags: ["Tri"] }
const invite = (id: string, over: object = {}) => ({ ...member, id, volunteerId: id, sentAt: day.toISOString(), usedAt: null, declinedAt: null, registered: false, recentlyContacted: false, ...over })
const question = (id: string, type: string) => ({ id, label: "mot", type, options: type === "choice" ? ["Bar", "Tri"] : [], required: true, roleName: null, answers: 2 })
const infoPage = (id: string, displayOrder: number) => ({ id, slug: id, title: "mot", content: "mot", displayOrder, roleNames: ["Bar"] })
const link = (id: string, name: string) => ({ id, code: id, name, roleNames: ["Bar"], missingRoles: ["Tri"], hideFull: true, url: "https://x.ch/fete", registrations: 2, people: 1 })
const history = (id: string, over: object = {}) => ({ id, createdAt: day, authorName: "Alix", subject: "mot", message: "mot", audienceLabel: "Bar", recipientCount: 3, delivery: { sent: 1, failed: 2, pending: 0 }, push: { pushRequested: true, pushDevices: 3, pushSent: 1, pushFailed: 1 }, retryable: 1, scheduledFor: day, ...over })
const batch = {
  id: "b1", kind: "member_invite", eventId: "e1", eventTitle: "mot", createdAt: day, actorName: "Alix", actorDeleted: false,
  delivery: { recipients: 3, sent: 1, heldSent: 1, heldNow: 2, maxHeldWaitSec: 185, failed: 2, pending: 0, cancelled: 1 }, targetedMessageId: "h1", failedInOutbox: 2, inOutbox: 3,
}
const preview = { state: "scheduled", reason: null, detail: null, ruleId: "r1", dueAt: "2031-06-12T06:00:00.000Z", localDay: "2031-06-12", recipientCount: 14, shiftCount: 22 }
const row = (answer: string, kind: string) => ({ answer, kind, confirmed: 1, waiting: 0 })
const answers = (confirmedCount: number, rows: object[]) => ({ confirmedCount, waitingCount: 1, questions: [{ id: "q1", label: "mot", type: "choice", rows }] })

/** What each screen shows, and the buttons that open its panels. */
const screens: [string, ReactNode, RegExp[]][] = [
  ["the invitations", <InvitationsManager key="s" eventId="e1" members={[member] as never} allTags={["Tri"]} invites={[invite("a", { registered: true }), invite("b", { declinedAt: day.toISOString() }), invite("c")] as never} />, []],
  ["the reminder rules", <EventReminderRulesForm key="s" eventId="e1" timeZone="Europe/Zurich" initialState={{ mode: "custom", rules: [{ id: "r1", unit: "days", value: 2, enabled: true }, { id: "r2", unit: "hours", value: 3, enabled: false }], preview } as never} />, [/Retirer le rappel/]],
  ["the manual reminder", <SendReminderButton key="s" eventId="e1" hasMessage volunteerCount={3} lastSentAt={new Date(Date.now() - 7_200_000).toISOString()} />, [/Envoyer le rappel/]],
  ["the group links", <GroupLinksManager key="s" eventId="e1" roles={["Bar", "Tri"]} published initialLinks={[link("l1", "mot"), link("l2", "Zed")]} embed={{ publicUrl: "https://x.ch/fete", eventTitle: "mot", eventSlug: "fete" }} />, [/Modifier/]],
  ["the questions", <QuestionsEditor key="s" eventId="e1" roles={[{ roleName: "Bar", leaders: 1 }]} initialQuestions={[question("q1", "choice"), question("q2", "number"), question("q3", "yesno")] as never} />, [/Modifier/]],
  ["the answers", <AnswerSummary key="s" eventId="e1" stamp="mot" summary={answers(2, [row("Bar", "option"), row("Tri", "removed")]) as never} />, []],
  ["the answers, with nobody confirmed", <AnswerSummary key="s" eventId="e1" stamp="mot" summary={answers(0, []) as never} />, []],
  ["the information pages", <EventPagesManager key="s" eventId="e1" sectorsAdopted initialPages={[infoPage("p1", 0), infoPage("p2", 1)]} postes={[{ name: "Bar", sector: "Tri" }]} />, [/Modifier/]],
  ["the QR code", <QrPrintView key="s" eventId="e1" title="mot" location="Bar" startDate={day.toISOString()} endDate={day.toISOString()} publicUrl="https://x.ch/fete" />, []],
  ["the sent messages", <MessageHistory key="s" eventId="e1" timeZone="Europe/Zurich" items={[history("h1"), history("h2", { retryable: 0, scheduledFor: null })]} />, []],
  ["the scheduled messages", <ScheduledMessages key="s" eventId="e1" timeZone="Europe/Zurich" items={[{ id: "m1", subject: "mot", message: "mot", audienceLabel: "Bar", authorName: "Alix", scheduledFor: day.toISOString(), when: "mot", pending: true, state: "mot" }]} />, [/Annuler l'envoi/]],
  ["the assistant's drafts", <AssistantDrafts key="s" eventId="e1" items={[{ id: "d1", clientName: "Bob", subject: "mot", message: "mot", audienceLabel: "Bar", created: "mot", expires: "mot", open: false }]} />, [/Supprimer/]],
  ["the batches", <SendBatchList key="s" timeZone="Europe/Zurich" messageIds={new Set(["h1"])} items={[batch] as never} />, []],
  ["the lists with no message", <><MessageHistory key="a" eventId="e1" timeZone="Europe/Zurich" items={[]} /><ScheduledMessages key="b" eventId="e1" timeZone="Europe/Zurich" items={[]} /><SendBatchList key="c" timeZone="Europe/Zurich" messageIds={new Set()} items={[]} /></>, []],
]

/** Dates, and sentences put together by the shared modules (message-history.ts, event-reminders.ts, question-answer-summary.ts…). */
const prepared = [
  "Le 4 juillet à 10:00 : Alix a modifié ce créneau. Alix a modifié ce créneau à 10:00.",
  "Prochain rappel : jeudi 12 juin à 08:00, pour 14 personnes (22 créneaux).",
  "1 envoyé, 2 en échec",
  "1 personne inscrite, 2 créneaux",
  "2 entrées trouvées.",
  "3 destinataires",
  // The list writes the reader's own time: another one on a machine in UTC.
  day.toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  ": 0 ou plus",
  "Alix a modifié ce créneau",
  "Tri (choix retiré)",
  "places : 1 → 2",
  "vendredi 4 juillet 2031",
]

const left = () => outside([...prepared, ...names])

it.each(screens)("%s: no text outside the catalogue, panel by panel", (_name, ui, buttons) => {
  show(ui)
  const seen = [left()]
  for (const button of buttons) { press(button); seen.push(left()) }
  expect(seen).toEqual(seen.map(() => []))
})

it("the message form has no text outside the catalogue, from the recipients to the preview", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ recipients: 3, pushDevices: 2, declinedExcluded: 1, waitlistOnly: 1, addressesToVerify: 2 }))))
  show(<TargetedMessageForm eventId="e1" roles={["Bar"]} shifts={[{ id: "s1", roleName: "Bar", name: "mot" }]} initialAudience={{ kind: "invited_without_shift" }} canSchedule />)
  await screen.findByText(/recevront ce message/)
  const seen = [left()]
  fireEvent.click(screen.getByRole("checkbox"))
  press(/aperçu/)
  seen.push(left())
  fireEvent.change(screen.getByRole("textbox", { name: /Objet/ }), { target: { value: "mot" } })
  fireEvent.change(screen.getByRole("textbox", { name: /Message/ }), { target: { value: "mot" } })
  await act(async () => { press(/aperçu/) })
  seen.push(left())
  expect(seen).toEqual([[], [], []])
})

it("the log has no text outside the catalogue: a list that fails, the list, a replay, a story", async () => {
  const entry = (id: string) => ({ id, action: "shift.updated", entityType: "Shift", entityId: "s1", actorType: "admin", actorId: "u1", actorName: "Alix", actorLabel: "Alix", createdAt: day.toISOString(), changes: { capacity: { from: 1, to: 2 } }, causeId: null, metadata: null })
  const labels = { s1: { roleName: "Bar", label: "Bar", date: day.toISOString(), startTime: "10:00", endTime: "12:00" } }
  show(<EventLogExplorer eventId="e1" />)
  await screen.findAllByText(/Impossible de charger/)
  const seen = [left()]
  cleanup()
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ entries: [entry("1"), entry("2")], shiftLabels: labels, nextCursor: "2", candidates: [] }))))
  show(<EventLogExplorer eventId="e1" />)
  await screen.findByRole("button", { name: /Charger plus/ })
  seen.push(left())
  cleanup()
  show(<ReplayView eventId="e1" scope={{ entityType: "Shift", entityId: "s1" }} onClear={vi.fn()} />)
  await screen.findByRole("slider")
  seen.push(left())
  cleanup()
  show(<StoryView eventId="e1" rootId="1" onClear={vi.fn()} />)
  await act(async () => { await new Promise((done) => setTimeout(done, 20)) })
  seen.push(left())
  expect(seen).toEqual([[], [], [], []])
})
