// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi, beforeEach } from "vitest"
import { csvDocument, csvLines, csvStart, memberCsvRow, membersCsvHeader, membersCsv, type MemberExportRow } from "@/lib/data-export"
import { textsOf } from "@/i18n/testing"
import emailLog from "../../messages/fr/communication/email-log.json"

const tExport = textsOf("membersExport")

// The members export, read and sent a batch of members at a time (#1369): the same file as one
// read of everything, with more members than one batch.

const requireOrgSessionMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/auth-guard", () => ({ requireOrgSession: requireOrgSessionMock }))

const prismaMock = vi.hoisted(() => ({
  organization: { findUnique: vi.fn() },
  deliveryOutcome: { findMany: vi.fn() },
  reminderOccurrence: { findMany: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }))

const ZONE = "Europe/Zurich"
type Args = { take?: number; cursor?: { id: string }; skip?: number; where?: { volunteerId?: { in: string[] } } }

// 450 members, in the file's order (name, first name, then id for namesakes).
const MEMBERS = Array.from({ length: 450 }, (_, i) => ({
  id: `m${String(i).padStart(3, "0")}`,
  firstName: i % 9 === 0 ? "=Zoé" : `Prénom ${i % 40}`,
  lastName: `Nom ${String(Math.floor(i / 3)).padStart(3, "0")}`,
  email: i % 7 === 0 ? null : `membre${i}@example.org`,
  phone: i % 5 === 0 ? "+41 79 000 00 00" : null,
  tags: i % 4 === 0 ? ["buvette", "montage"] : [],
  active: i % 11 !== 0,
  notes: i % 13 === 0 ? "Préfère le matin ; allergie \"noix\"\nligne 2" : null,
  birthDate: null,
  availabilityPeriods: i % 6 === 0 ? ["morning"] : [],
  availabilityNote: null,
  createdAt: new Date("2026-03-01T10:00:00Z"),
  _count: { registrations: i % 8 },
}))
const OUTCOMES = MEMBERS.filter((_, i) => i % 10 === 3).flatMap((m) => [
  { volunteerId: m.id, kind: "reminder_j1", outcome: "bounced", reason: "mailbox_full", createdAt: new Date("2026-05-02T08:00:00Z") },
  { volunteerId: m.id, kind: "confirmation", outcome: "sent", reason: null, createdAt: new Date("2026-04-02T08:00:00Z") },
])
const ACCEPTANCES = MEMBERS.filter((_, i) => i % 3 === 1).flatMap((m) => [
  { volunteerId: m.id, charterAcceptedAt: new Date("2026-06-10T09:00:00Z") },
  { volunteerId: m.id, charterAcceptedAt: new Date("2026-02-10T09:00:00Z") },
])
const REMINDERS = MEMBERS.filter((_, i) => i % 25 === 4).map((m) => ({
  volunteerId: m.id, localDay: "2026-06-20", status: "sent", dueAt: new Date("2026-06-19T07:00:00Z"), sentAt: new Date("2026-06-19T07:01:00Z"),
  event: { title: "Fête du village" }, rule: { unit: "hours", value: 24 },
}))

const volunteerFindMany = vi.fn(async (args: Args) => {
  const from = args.cursor ? MEMBERS.findIndex((m) => m.id === args.cursor!.id) + (args.skip ?? 0) : 0
  return MEMBERS.slice(from, from + (args.take ?? MEMBERS.length))
})
const forIds = <T extends { volunteerId: string }>(rows: T[]) => vi.fn(async (args: Args) => rows.filter((r) => args.where!.volunteerId!.in.includes(r.volunteerId)))
const registrationFindMany = forIds(ACCEPTANCES)

async function exportFile() {
  const { GET } = await import("@/app/api/admin/members/export/route")
  const res = await GET()
  // The bytes as sent: Response.text() would drop the byte order mark spreadsheets rely on.
  return { res, text: new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer()) }
}

describe("GET /api/admin/members/export", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireOrgSessionMock.mockResolvedValue({ db: { volunteer: { findMany: volunteerFindMany }, registration: { findMany: registrationFindMany } }, organizationId: "org-a" })
    prismaMock.organization.findUnique.mockResolvedValue({ name: "Org A", timeZone: ZONE })
    prismaMock.deliveryOutcome.findMany.mockImplementation(forIds(OUTCOMES))
    prismaMock.reminderOccurrence.findMany.mockImplementation(forIds(REMINDERS))
  })

  it("sends every member once, in order, with more members than one batch", async () => {
    const { res, text } = await exportFile()
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8")
    expect(res.headers.get("Content-Disposition")).toMatch(/^attachment; filename=".*membres.*\.csv"$/)
    const lines = text.split("\r\n")
    // Header, 450 members (13 of the notes hold a line break inside quotes), final line end.
    expect(text.endsWith("\r\n")).toBe(true)
    expect(text.match(/membre\d+@example\.org/g)).toHaveLength(MEMBERS.filter((m) => m.email).length)
    expect(lines[0]).toBe(`﻿${membersCsvHeader(tExport).join(";")}`)
    expect(text.indexOf("Nom 000")).toBeLessThan(text.indexOf("Nom 149"))
  })

  it("reads the members and what the export says about them a batch at a time", async () => {
    await exportFile()
    expect(volunteerFindMany).toHaveBeenCalledTimes(3)
    expect(volunteerFindMany.mock.calls.map(([a]) => a.cursor?.id ?? null)).toEqual([null, "m199", "m399"])
    for (const [a] of volunteerFindMany.mock.calls) expect(a.take).toBe(200)
    for (const read of [prismaMock.deliveryOutcome.findMany, registrationFindMany, prismaMock.reminderOccurrence.findMany]) {
      expect(read).toHaveBeenCalledTimes(3)
      for (const [a] of read.mock.calls) expect((a as Args).where!.volunteerId!.in.length).toBeLessThanOrEqual(200)
    }
    // The outcomes stay those of this organisation.
    for (const [a] of prismaMock.deliveryOutcome.findMany.mock.calls) expect(a.where.organizationId).toBe("org-a")
  })

  it("is the same file as the one built from a single read of everything", async () => {
    const { text } = await exportFile()
    const { kindLabel } = await import("@/lib/outbox-view")
    const rows: MemberExportRow[] = MEMBERS.map(({ _count, id, ...m }) => ({
      ...m,
      registrationCount: _count.registrations,
      deliveryOutcomes: OUTCOMES.filter((o) => o.volunteerId === id).map((o) => ({
        date: o.createdAt, kind: kindLabel(textsOf("emailLog"), o.kind),
        outcome: (emailLog.outcomes as Record<string, string>)[o.outcome] ?? o.outcome,
        reason: o.reason ? ((emailLog.reasons as Record<string, string>)[o.reason] ?? o.reason) : null,
      })),
      charterAcceptedAt: ACCEPTANCES.find((a) => a.volunteerId === id)?.charterAcceptedAt ?? null,
      reminderOccurrences: REMINDERS.filter((r) => r.volunteerId === id).map((r) => ({
        eventTitle: r.event.title, localDay: r.localDay, status: r.status, dueAt: r.dueAt, sentAt: r.sentAt, ruleHours: 24,
      })),
    }))
    expect(text).toBe(membersCsv(tExport, rows, ZONE))
  })

  it.each([0, 1, 200, 201, 400])("ends cleanly with %i members", async (count) => {
    volunteerFindMany.mockImplementation(async (args: Args) => {
      const all = MEMBERS.slice(0, count)
      const from = args.cursor ? all.findIndex((m) => m.id === args.cursor!.id) + (args.skip ?? 0) : 0
      return all.slice(from, from + (args.take ?? all.length))
    })
    const { text } = await exportFile()
    expect(text.startsWith(`\uFEFF${membersCsvHeader(tExport).join(";")}\r\n`)).toBe(true)
    expect(text.endsWith("\r\n")).toBe(true)
    const expectedReads = Math.floor(count / 200) + 1
    expect(volunteerFindMany).toHaveBeenCalledTimes(expectedReads)
    expect((text.match(/;(oui|non);/g) ?? []).length).toBe(count)
  })

  it("a failure of the first read is an error, not a file cut short", async () => {
    volunteerFindMany.mockRejectedValueOnce(new Error("database unreachable"))
    const { GET } = await import("@/app/api/admin/members/export/route")
    await expect(GET()).rejects.toThrow("database unreachable")
  })
})

describe("the CSV in pieces", () => {
  it("csvStart then csvLines per batch is csvDocument", () => {
    const header = ["A", "B"]
    const rows = [["1", "x;y"], ["=2", "\"q\""], [3, null]]
    expect(csvStart(header) + csvLines(rows.slice(0, 2)) + csvLines(rows.slice(2))).toBe(csvDocument(header, rows))
    expect(csvStart(header) + csvLines([])).toBe(csvDocument(header, []))
  })

  it("memberCsvRow has one cell per header column", () => {
    const row = memberCsvRow(tExport, {
      firstName: "Aline", lastName: "Dubois", email: null, phone: null, tags: [], active: true, notes: null, birthDate: null,
      availabilityPeriods: [], availabilityNote: null, registrationCount: 0, createdAt: new Date("2026-03-01T10:00:00Z"),
    } as MemberExportRow, ZONE)
    expect(row).toHaveLength(membersCsvHeader(tExport).length)
  })
})
