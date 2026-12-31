import { describe, it, expect } from "vitest"
import { activityCsv, csvCell, csvDocument, eventArchive, exportFileName, memberHoursCsv, membersCsv, stripSecrets } from "../data-export"
import { textsOf } from "@/i18n/testing"

const tExport = textsOf("membersExport")

// Data export and portability (#384).
describe("csv", () => {
  it("quotes only what needs it and writes an Excel-friendly document", () => {
    expect(csvCell("plain")).toBe("plain")
    expect(csvCell('a;b "c"')).toBe('"a;b ""c"""')
    expect(csvCell(null)).toBe("")
    const doc = csvDocument(["A", "B"], [["x", 1], ["y;z", null]])
    expect(doc.startsWith("﻿A;B\r\n")).toBe(true)
    expect(doc).toContain('"y;z";')
    expect(doc.endsWith("\r\n")).toBe(true)
  })

  it("members: one row per member with tags, availability, notes and counts", () => {
    const csv = membersCsv(tExport, [{
      firstName: "Zoé", lastName: "Roy", email: "z@x.ch", phone: null, tags: ["bar", "cuisine"], active: false, notes: "aime le matin",
      birthDate: new Date("2000-05-06T00:00:00Z"), availabilityPeriods: ["matin"], availabilityNote: null, createdAt: new Date("2026-07-04T08:00:00Z"), registrationCount: 3,
    }], "Europe/Zurich")
    const line = csv.split("\r\n")[1]
    expect(line).toBe("Zoé;Roy;z@x.ch;;bar, cuisine;non;2000-05-06;matin;;aime le matin;3;04/07/2026 10:00;;;")
  })

  // #569: proof of acceptance of the volunteer charter is the member's own data too.
  it("members: last charter acceptance date, empty when every registration was added manually", () => {
    const withAcceptance = membersCsv(tExport, [{
      firstName: "Zoé", lastName: "Roy", email: "z@x.ch", phone: null, tags: [], active: true, notes: null,
      birthDate: null, availabilityPeriods: [], availabilityNote: null, createdAt: new Date("2026-07-04T08:00:00Z"), registrationCount: 1,
      charterAcceptedAt: new Date("2026-07-04T08:00:00Z"),
    }], "Europe/Zurich")
    expect(withAcceptance.split("\r\n")[1]).toContain("04/07/2026 10:00")

    const withoutAcceptance = membersCsv(tExport, [{
      firstName: "Zoé", lastName: "Roy", email: "z@x.ch", phone: null, tags: [], active: true, notes: null,
      birthDate: null, availabilityPeriods: [], availabilityNote: null, createdAt: new Date("2026-07-04T08:00:00Z"), registrationCount: 1,
      charterAcceptedAt: null,
    }], "Europe/Zurich")
    expect(withoutAcceptance.split("\r\n")[1].endsWith(";")).toBe(true)
  })

  // #598: a member's own delivery outcomes are their own data, included in the export used to
  // answer an access request — in French words, never the raw SMTP reply or the address.
  it("members: delivery outcomes are listed in French words, without any raw SMTP detail", () => {
    const csv = membersCsv(tExport, [{
      firstName: "Zoé", lastName: "Roy", email: "z@x.ch", phone: null, tags: [], active: true, notes: null,
      birthDate: null, availabilityPeriods: [], availabilityNote: null, createdAt: new Date("2026-07-04T08:00:00Z"), registrationCount: 0,
      deliveryOutcomes: [{ date: new Date("2026-07-05T08:00:00Z"), kind: "Confirmation d'inscription", outcome: "refus définitif", reason: "boîte aux lettres introuvable" }],
    }], "Europe/Zurich")
    const line = csv.split("\r\n")[1]
    expect(line).toContain("05/07/2026 10:00 Confirmation d'inscription : refus définitif (boîte aux lettres introuvable)")
  })

  // #1139: the occurrence rows identify the member's event, day, rule and delivery state; the
  // access-request export carries them in plain French words, with the timestamps.
  it("members: reminder occurrence history in French, with the event day, state and timing", () => {
    const csv = membersCsv(tExport, [{
      firstName: "Zoé", lastName: "Roy", email: "z@x.ch", phone: null, tags: [], active: true, notes: null,
      birthDate: null, availabilityPeriods: [], availabilityNote: null, createdAt: new Date("2026-07-04T08:00:00Z"), registrationCount: 1,
      reminderOccurrences: [
        { eventTitle: "Fête", localDay: "2030-06-01", status: "sent", dueAt: new Date("2030-06-01T06:00:00Z"), sentAt: new Date("2030-06-01T06:00:00Z"), ruleHours: 2 },
        { eventTitle: "Fête", localDay: "2030-06-02", status: "failed", dueAt: new Date("2030-06-02T06:00:00Z"), sentAt: null, ruleHours: 24 },
        { eventTitle: "Autre", localDay: "2030-06-03", status: "cancelled", dueAt: new Date("2030-06-03T06:00:00Z"), sentAt: null, ruleHours: null },
      ],
    }], "Europe/Zurich")
    const line = csv.split("\r\n")[1]
    expect(csv.split("\r\n")[0]).toContain("Rappels automatiques (historique)")
    expect(line).toContain("01/06/2030 « Fête » : envoyé le 01/06/2030 08:00, 2 h avant")
    expect(line).toContain("02/06/2030 « Fête » : échec de l'envoi (prévu le 02/06/2030 08:00), 24 h avant")
    expect(line).toContain("03/06/2030 « Autre » : annulé (prévu le 03/06/2030 08:00)")
  })

  it("hours by volunteer: one row per member, a total line, and neutralised formula-like names (#557, #567)", () => {
    const csv = memberHoursCsv(tExport, [
      { firstName: "Zoé", lastName: "Roy", eventsCount: 2, shiftsCount: 3, plannedHours: 4.5, attestedHours: 2 },
      { firstName: "=cmd", lastName: "Dupont", eventsCount: 1, shiftsCount: 1, plannedHours: 0, attestedHours: 2 },
    ])
    const lines = csv.split("\r\n")
    expect(lines[0]).toBe("﻿Prénom;Nom;Événements;Créneaux;Heures prévues;Heures attestées;Participations terminées avant la fin")
    expect(lines[1]).toBe("Zoé;Roy;2;3;4.5;2;0")
    expect(lines[2]).toBe("'=cmd;Dupont;1;1;0;2;0")
    expect(lines[3]).toBe("Total;;;4;4.5;4;0")
  })

  it("hours by volunteer: the total line has no floating-point artefacts, for planned and attested hours (#1552)", () => {
    const csv = memberHoursCsv(tExport, [
      { firstName: "Zoé", lastName: "Roy", eventsCount: 1, shiftsCount: 1, plannedHours: 1.1, attestedHours: 0.1 },
      { firstName: "Léo", lastName: "Dupont", eventsCount: 1, shiftsCount: 1, plannedHours: 2.2, attestedHours: 0.7 },
    ])
    expect(csv.split("\r\n")[3]).toBe("Total;;;2;3.3;0.8;0")
  })

  it("hours by volunteer with an hourly rate (#867): estimated amounts from the minutes, rate and currency on every line", () => {
    const rate = { cents: 2550, currency: "CHF" as const, setAt: null }
    const csv = memberHoursCsv(tExport, [
      // 2 h 50 planned, 1 h 20 attested: amounts from the minutes (72.25 and 34.00), not from the rounded hours.
      { firstName: "Zoé", lastName: "Roy", eventsCount: 2, shiftsCount: 3, plannedHours: 2.83, attestedHours: 1.33, plannedMinutes: 170, attestedMinutes: 80 },
      { firstName: "Léo", lastName: "Dupont", eventsCount: 1, shiftsCount: 1, plannedHours: 1, attestedHours: 0, plannedMinutes: 60, attestedMinutes: 0 },
    ], rate)
    const lines = csv.split("\r\n")
    expect(lines[0]).toBe("\uFEFFPrénom;Nom;Événements;Créneaux;Heures prévues;Heures attestées;Participations terminées avant la fin;Valorisation estimée des heures prévues;Valorisation estimée des heures attestées;Taux horaire;Devise")
    expect(lines[1]).toBe("Zoé;Roy;2;3;2.83;1.33;0;72.25;34;25.5;CHF")
    expect(lines[2]).toBe("Léo;Dupont;1;1;1;0;0;25.5;0;25.5;CHF")
    // The total adds up the members' amounts; the rate is repeated, never summed.
    expect(lines[3]).toBe("Total;;;4;3.83;1.33;0;97.75;34;25.5;CHF")
  })

  it("hours by volunteer without a rate: the same file as before (#867)", () => {
    const rows = [{ firstName: "Zoé", lastName: "Roy", eventsCount: 1, shiftsCount: 1, plannedHours: 1, attestedHours: 1, plannedMinutes: 60, attestedMinutes: 60 }]
    expect(memberHoursCsv(tExport, rows, null)).toBe(memberHoursCsv(tExport, rows))
    expect(memberHoursCsv(tExport, rows).split("\r\n")[0]).toBe("\uFEFFPrénom;Nom;Événements;Créneaux;Heures prévues;Heures attestées;Participations terminées avant la fin")
  })

  it("hours by volunteer: early departures are a count in their own column, the other values unchanged (#1141)", () => {
    const csv = memberHoursCsv(tExport, [
      { firstName: "Zoé", lastName: "Roy", eventsCount: 1, shiftsCount: 2, plannedHours: 4, attestedHours: 2, endedEarlyCount: 1 },
    ])
    const lines = csv.split("\r\n")
    expect(lines[0]).toBe("\uFEFFPrénom;Nom;Événements;Créneaux;Heures prévues;Heures attestées;Participations terminées avant la fin")
    expect(lines[1]).toBe("Zoé;Roy;1;2;4;2;1")
    expect(lines[2]).toBe("Total;;;2;4;2;1")
  })

  it("activity: changes serialized as JSON", () => {
    const csv = activityCsv(tExport, [{ createdAt: new Date("2026-07-04T08:00:00Z"), actorType: "admin", actorLabel: "Léa", action: "member.updated", entityType: "Member", entityId: "m1", changes: { tags: { from: [], to: ["bar"] } } }], "Europe/Zurich")
    expect(csv.split("\r\n")[1]).toBe('04/07/2026 10:00;Léa;admin;member.updated;Member;m1;"{""tags"":{""from"":[],""to"":[""bar""]}}"')
  })
})

describe("event archive", () => {
  it("bundles everything and strips every token or hash, however deep", () => {
    const archive = eventArchive({
      organization: { name: "Org", slug: "org" },
      event: { id: "e1", title: "Fête", slug: "fete" },
      shifts: [{ id: "s1", roleName: "Bar" }],
      registrations: [{ id: "r1", editTokenHash: "h", editTokenEnc: "enc", editTokenLegacy: null, volunteer: { firstName: "A", lastName: "B", email: null, phone: null } }],
      pages: [], sectorLeaders: [{ roleName: "Bar", name: "Léa", email: "l@x.ch", createdAt: new Date() }], milestones: [],
      logs: [{ id: "l1", action: "shift.created", changes: { token: "nope", label: { from: null, to: "Bar" } } }],
      exportedAt: new Date("2026-07-04T08:00:00Z"),
    })
    const text = JSON.stringify(archive)
    expect(text).not.toMatch(/editToken|"token"|tokenHash|"enc"/)
    expect(archive.counts).toEqual({ shifts: 1, registrations: 1, pages: 0, sectorLeaders: 1, milestones: 0, log: 1 })
    expect(archive.format).toBe("benevol-event-archive")
    expect(stripSecrets({ a: { tokenHash: "x", keep: 1 } })).toEqual({ a: { keep: 1 } })
  })

  it("removes the organisation-wide personal link's token from every volunteer of the archive (#1429)", () => {
    const row = { id: "v1", firstName: "Ana", orgLinkTokenHash: "h".repeat(64), orgLinkTokenEnc: "v2:k1:iv:tag:ct", orgLinkTokenLegacy: "clear-org-token", orgLinkIssuedAt: "2026-01-02" }
    expect(stripSecrets({ registrations: [{ id: "r1", volunteer: row }] })).toEqual({ registrations: [{ id: "r1", volunteer: { id: "v1", firstName: "Ana", orgLinkIssuedAt: "2026-01-02" } }] })
    const text = JSON.stringify(stripSecrets({ registrations: [{ volunteer: row }] }))
    expect(text).not.toMatch(/orgLinkToken|clear-org-token/)
  })

  it("names files safely", () => {
    expect(exportFileName("Fête d'été 2026 !", new Date("2026-07-04T10:00:00Z"), "json")).toBe("fete-d-ete-2026-2026-07-04.json")
    expect(exportFileName("", new Date("2026-07-04T10:00:00Z"), "csv")).toBe("export-2026-07-04.csv")
  })
})
