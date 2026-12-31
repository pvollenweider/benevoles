// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { organisationReport, organisationReportCsv, reportDays, type ReportEvent } from "../organisation-report"
import { volunteerHourEntries, type HourRegistration } from "../volunteer-hours"
import { textsOf } from "@/i18n/testing"

const tExport = textsOf("membersExport")
const tReport = textsOf("membersReport")

const fete: ReportEvent = { id: "e1", title: "Fête du village", location: "Saint-Savin", startDate: "2026-06-12", endDate: "2026-06-13" }
const repair: ReportEvent = { id: "e2", title: "Repair café", location: null, startDate: "2026-03-07", endDate: "2026-03-07" }

let n = 0
function reg(volunteerId: string, event: ReportEvent, day: string, start: string, end: string, over: Partial<HourRegistration> & { shiftId?: string; cancelledShift?: boolean } = {}): HourRegistration {
  n++
  return {
    id: `r${n}`, volunteerId, status: over.status ?? "active", checkedInAt: over.checkedInAt ?? null, attendanceStatus: over.attendanceStatus ?? null, outsideVolunteering: false,
    shift: { id: over.shiftId ?? `s${n}`, roleName: "Bar", label: "Bar", date: day, startTime: start, endTime: end, status: over.cancelledShift ? "cancelled" : "open" },
    event: { id: event.id, title: event.title, kind: "benevolat" },
  }
}

const present = new Date("2026-06-12T18:00:00Z")
const report = (regs: HourRegistration[]) =>
  organisationReport(volunteerHourEntries(regs, "Europe/Paris", { from: "2026-01-01", to: "2026-12-31" }), [fete, repair])

describe("organisation report per event (#1939)", () => {
  it("one line per event, oldest first, with distinct people, shifts and hours", () => {
    const r = report([
      reg("anna", fete, "2026-06-12", "18:00", "22:00", { shiftId: "bar1", checkedInAt: present }),
      reg("lucas", fete, "2026-06-12", "18:00", "22:00", { shiftId: "bar1" }),
      reg("anna", fete, "2026-06-13", "10:00", "12:00", { shiftId: "rangement" }),
      reg("anna", repair, "2026-03-07", "09:00", "12:00", { checkedInAt: present }),
    ])
    expect(r.lines.map((l) => l.event.title)).toEqual(["Repair café", "Fête du village"])
    const f = r.lines[1]
    expect([f.volunteers, f.shifts, f.participations, f.plannedMinutes, f.attestedMinutes]).toEqual([2, 2, 3, 600, 240])
    expect([f.firstDay, f.lastDay]).toEqual(["2026-06-12", "2026-06-13"])
    expect(r.total).toEqual({ events: 2, volunteers: 2, shifts: 3, participations: 4, plannedMinutes: 780, attestedMinutes: 420, endedEarlyCount: 0 })
    expect(r.overlapAcrossEvents).toBe(false)
  })

  it("leaves out cancelled registrations, cancelled shifts and days outside the period", () => {
    const r = report([
      reg("anna", fete, "2026-06-12", "18:00", "22:00", { status: "cancelled" }),
      reg("anna", fete, "2026-06-12", "18:00", "22:00", { cancelledShift: true }),
      reg("anna", repair, "2025-12-31", "09:00", "12:00"),
    ])
    expect(r.lines).toEqual([])
    expect(r.total.events).toBe(0)
  })

  it("counts an early departure as a participation, never as attested hours", () => {
    const r = report([reg("anna", fete, "2026-06-12", "18:00", "22:00", { checkedInAt: present, attendanceStatus: "left_early" })])
    expect([r.lines[0].endedEarlyCount, r.lines[0].attestedMinutes, r.lines[0].plannedMinutes]).toEqual([1, 0, 240])
  })

  it("counts once the time one person held on two events at the same time, and says so", () => {
    const r = report([
      reg("anna", fete, "2026-06-12", "18:00", "22:00"),
      reg("anna", repair, "2026-06-12", "20:00", "22:00"),
    ])
    expect(r.lines.reduce((m, l) => m + l.plannedMinutes, 0)).toBe(360)
    expect(r.total.plannedMinutes).toBe(240)
    expect(r.overlapAcrossEvents).toBe(true)
    expect(r.total.volunteers).toBe(1)
  })

  it("writes the CSV, with the valuation when a rate is set", () => {
    const r = report([reg("anna", fete, "2026-06-12", "18:00", "22:00", { checkedInAt: present })])
    const plain = organisationReportCsv(tExport, r).split("\r\n")
    expect(plain[0]).toBe("\uFEFFÉvénement;Lieu;Dates des créneaux;Bénévoles;Créneaux;Participations;Heures prévues;Heures attestées;Participations terminées avant la fin")
    expect(plain[1]).toBe("Fête du village;Saint-Savin;12.06.2026;1;1;1;4;4;0")
    expect(plain[2]).toBe("Total (1 événement);;;1;1;1;4;4;0")
    const valued = organisationReportCsv(tExport, r, { cents: 1250, currency: "EUR", setAt: null } as never).split("\r\n")
    expect(valued[1].endsWith(";50;50;12.5;EUR")).toBe(true)
    expect(valued[2].endsWith(";50;50;12.5;EUR")).toBe(true)
  })

  it("says the days of a line", () => {
    expect(reportDays("2026-03-07", "2026-03-07")).toBe("07.03.2026")
    expect(reportDays("2026-06-12", "2026-06-13")).toBe("12.06.2026 – 13.06.2026")
  })
})

describe("organisation report wording (#1939)", () => {
  it("writes the period, days and hours in words", async () => {
    const { reportDaysLong, reportPeriodLabel, reportHours } = await import("../organisation-report")
    expect(reportPeriodLabel(tReport, "2026-01-01", "2026-12-31")).toBe("Du 1er janvier 2026 au 31 décembre 2026")
    expect(reportDaysLong(tReport, "2026-03-07", "2026-03-07")).toBe("7 mars 2026")
    expect(reportDaysLong(tReport, "2026-06-12", "2026-06-13")).toBe("du 12 juin 2026 au 13 juin 2026")
    expect(reportHours(780)).toBe("13\u00a0h")
    expect(reportHours(210)).toBe("3\u00a0h\u00a030")
    expect(reportHours(45)).toBe("45\u00a0min")
  })

  it("sums up the year with singular and plural, and the value when there is a rate", async () => {
    const { reportSummary } = await import("../organisation-report")
    const one = report([reg("anna", fete, "2026-06-12", "18:00", "22:00", { checkedInAt: present })])
    expect(reportSummary(tReport, one)).toBe("1\u00a0événement, 1\u00a0bénévole, 4\u00a0h prévues dont 4\u00a0h attestées.")
    const two = report([reg("anna", fete, "2026-06-12", "18:00", "22:00"), reg("lucas", repair, "2026-03-07", "09:00", "12:00")])
    expect(reportSummary(tReport, two, { attested: "0,00 €", rate: "25,00 € de l'heure" })).toBe(
      "2\u00a0événements, 2\u00a0bénévoles différents, 7\u00a0h prévues dont 0\u00a0min attestées. Valeur estimée des heures attestées : 0,00 € (25,00 € de l'heure).",
    )
  })
})
