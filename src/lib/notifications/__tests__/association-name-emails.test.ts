// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"

vi.hoisted(() => { process.env.NEXT_PUBLIC_APP_URL = "https://www.benevol.app" })
const m = vi.hoisted(() => ({ org: vi.fn() }))
vi.mock("../../prisma", () => ({ prisma: { organization: { findUnique: m.org }, deliveryOutcome: { create: vi.fn() } } }))
vi.mock("@/lib/env", () => ({ env: { AUTH_SECRET: "a".repeat(32) } }))

import { render } from "../templates"
import { emailChannel } from "../channels/email"
import { frenchCancelDeadline } from "../../cancel-deadline-answer"
import { cancelPolicySentence, reminderCancelNotice } from "../../cancel-deadline-text"
import type { NotificationKind, NotificationPayload } from "../types"
import { frenchTimes } from "../../spoken-time-answer"

/**
 * Volunteers read the association's own name in their emails, never « l'organisation ». The name
 * must read well whatever it is: a plural one never follows « de » or « à », nor is a verb's subject.
 */
const NAME = "Les Amis du Parc"
const base = { volunteerName: "Julie Martin", eventTitle: "Fête du parc", orgSlug: "parc", eventSlug: "fete", editToken: "tok" }
const shift = { label: "Accueil", roleName: "Accueil", date: "2030-07-12", startTime: "09:00", endTime: "12:30" }
const absenceDate = { day: "2030-07-12", eventTitle: "Fête du parc", roleName: "Accueil", startTime: "09:00", endTime: "12:30" }
const handover = { holderName: "Julie Martin", recipientName: "Paul Roux", eventTitle: "Fête du parc", roleName: "Accueil", startTime: "09:00", endTime: "12:30", days: ["2030-07-12"], orgSlug: "parc", editToken: "tok" }
const call = { ...base, shift, place: null, placesFree: 1, requiresApproval: true, callUrl: "https://parc.benevol.app/x" }

/** Kind, data, and whether the sentence itself must carry the name. */
const EMAILS: [string, NotificationKind, Record<string, unknown>][] = [
  ["request received", "registration_requested", { ...base, shifts: [shift] }],
  ["request refused", "registration_refused", { ...base, shiftLabel: "Accueil", note: "À une autre fois !" }],
  ["place removed", "registration_removed", { ...base, shifts: [shift] }],
  ["place restored", "registration_restored", { ...base, status: "active", shift, newLink: true }],
  ["request restored", "registration_restored", { ...base, status: "requested", shift }],
  ["added, organiser known", "registration_added_by_organizer", { ...base, organizerName: "Camille Favre", shifts: [shift, shift] }],
  ["absence changed", "absence_recorded", { ...base, fromDay: "2030-07-10", untilDay: "2030-07-14", changed: true, cancelled: [absenceDate], kept: [] }],
  ["confirmation with the general link", "registration_confirmation", { ...base, shifts: [shift], orgToken: "org-tok" }],
  ["general link", "org_personal_link", { ...base, orgToken: "org-tok" }],
  ["general link renewed", "org_personal_link_renewed", { ...base, orgToken: "org-tok" }],
  ["withdrawn", "registration_withdrawn", { ...base, what: "Ton inscription a été annulée", when: "le 9 juillet à 14:05", shift }],
  ["added, organiser unknown", "registration_added_by_organizer", { ...base, organizerName: null, shifts: [shift] }],
  ["replacement call, one place", "replacement_call", call],
  ["replacement call, several places", "replacement_call", { ...call, placesFree: 2 }],
  ["absence, one place kept", "absence_recorded", { ...base, fromDay: "2030-07-10", untilDay: "2030-07-14", changed: false, cancelled: [], kept: [absenceDate] }],
  ["absence, places kept", "absence_recorded", { ...base, fromDay: "2030-07-10", untilDay: "2030-07-14", changed: false, cancelled: [], kept: [absenceDate, absenceDate] }],
  ["swap refused", "shift_swap_ended", { ...base, outcome: "refused", kept: shift }],
  ["swaps switched off", "shift_swap_ended", { ...base, outcome: "cancelled", kept: shift }],
  ["availability", "availability_request", { firstName: "Julie", eventTitle: "Fête du parc", datesLabel: "le 12 juillet", token: "t", orgSlug: "parc", reminder: true, deadlineLabel: null }],
  ["handover pending, holder", "series_handover_pending", { ...handover, audience: "holder" }],
  ["handover pending, recipient", "series_handover_pending", { ...handover, audience: "recipient" }],
  ["handover declined, holder", "series_handover_ended", { ...handover, audience: "holder", outcome: "declined", reason: null }],
  ["handover declined, recipient", "series_handover_ended", { ...handover, audience: "recipient", outcome: "declined", reason: null }],
]

const payload = (kind: NotificationKind, data: Record<string, unknown>): NotificationPayload =>
  ({ kind, organizationId: "org-1", recipient: { email: "julie@example.org", name: "Julie" }, data })

describe("the association's name in volunteer emails", () => {
  it.each(EMAILS)("%s: by its name, in text and html", (_label, kind, data) => {
    const email = render(payload(kind, { ...data, organizationName: NAME }))
    for (const body of [email.text, email.html]) {
      expect(body).toContain(NAME)
      expect(body).not.toMatch(/organisation/i)
      expect(body).not.toMatch(/(^|[\s'’])(de|à) (<strong>)?Les Amis/)
      expect(body).not.toMatch(/Les Amis du Parc(<\/strong>)? (a|te|t'|t’|aimerait|propose)\b/)
    }
  })

  it.each(EMAILS)("%s: escaped in html", (_label, kind, data) => {
    const { html } = render(payload(kind, { ...data, organizationName: "Club <b>& Cie" }))
    expect(html).not.toContain("Club <b>")
    expect(html).toContain("Club &lt;b&gt;&amp; Cie")
  })

  it("without a name, no « undefined » nor « l'organisation »", () => {
    for (const [, kind, data] of EMAILS.filter(([, k]) => !["replacement_call", "absence_recorded", "availability_request", "series_handover_pending", "org_personal_link", "org_personal_link_renewed"].includes(k))) {
      const { text, html } = render(payload(kind, data))
      expect(text + html).not.toMatch(/undefined|organisation/i)
    }
  })

  it("the cancellation deadline says whom to tell", () => {
    const setting = { cancelDeadlineDays: 2, cancelDeadlineHours: null }
    expect(cancelPolicySentence(frenchCancelDeadline, setting, NAME)).toMatch(/Passé ce délai, préviens Les Amis du Parc\.$/)
    const when = { date: new Date("2030-07-12T00:00:00Z"), startTime: "09:00", endTime: "12:30" }
    expect(reminderCancelNotice(frenchCancelDeadline, frenchTimes, when, setting, "Europe/Zurich", new Date("2030-07-01T00:00:00Z"), NAME)).toMatch(/préviens Les Amis du Parc\.$/)
    expect(reminderCancelNotice(frenchCancelDeadline, frenchTimes, when, setting, "Europe/Zurich", new Date("2030-07-11T00:00:00Z"), NAME)).toMatch(/préviens directement Les Amis du Parc\.$/)
  })

  it("the channel adds the name to an email queued without it, and never replaces one", async () => {
    delete process.env.SMTP_HOST
    m.org.mockResolvedValue({ name: NAME, slug: "parc", active: true, replyToEmail: null, logo: null })
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const removed = payload("registration_removed", { ...base, shifts: [shift] })
    await emailChannel.send(removed)
    expect(log.mock.calls.flat().join("\n")).toContain("a été annulée par Les Amis du Parc :")
    log.mockClear()
    await emailChannel.send({ ...removed, data: { ...removed.data, organizationName: "Ancien nom" } })
    expect(log.mock.calls.flat().join("\n")).toContain("a été annulée par Ancien nom :")
    log.mockRestore()
  })
})
