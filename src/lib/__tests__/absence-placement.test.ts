// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import { outsideAnswer } from "../availability-answer"
import { absenceAckKey, absenceDetail, absenceOn, ackLabel, judgeAbsenceAcks } from "../availability-assist"
import { absenceAckEvidenceText, describeChanges, describeEntry } from "../event-log-narrative"
import { renderRegistrationAddedByOrganizer } from "../notifications/templates/registration"

const fit = textsOf("availabilityFit")

// A declared absence blocks placements on the organisation's side (#1923): the pure parts.

const absence = { id: "abs-1", fromDay: "2031-03-10", untilDay: "2031-03-15" }
const shift = (id: string, day: string) => ({ id, date: new Date(`${day}T00:00:00Z`), name: "Caisse" })

describe("absence acknowledgement", () => {
  it("asks for one box per shift inside the absence, none outside", () => {
    const out = judgeAbsenceAcks({ volunteerId: "v1", shifts: [shift("s1", "2031-03-09"), shift("s2", "2031-03-10"), shift("s3", "2031-03-15"), shift("s4", "2031-03-16")], absences: [absence], acks: [] })
    expect(out.missing.map((m) => m.shiftId)).toEqual(["s2", "s3"])
    expect(out.missing[0]).toMatchObject({ state: "absent", said: absence })
    expect(outsideAnswer(out.missing)[0]).toMatchObject({ detail: "Absence déclarée du lundi 10 mars au samedi 15 mars", label: "Absence déclarée ce jour-là" })
    expect(outsideAnswer(out.missing)[0]).not.toHaveProperty("said")
    expect(out.acknowledged).toEqual([])
  })

  it("accepts the box given for this absence and these days only", () => {
    const key = absenceAckKey({ volunteerId: "v1", shiftId: "s2", day: "2031-03-10", absence })
    const ok = judgeAbsenceAcks({ volunteerId: "v1", shifts: [shift("s2", "2031-03-10")], absences: [absence], acks: [key] })
    expect(ok.missing).toEqual([])
    expect(ok.acknowledged).toEqual([{ kind: "absence", volunteerId: "v1", shiftId: "s2", key, day: "2031-03-10", absence }])
    // The absence moved: the old box no longer applies.
    const moved = judgeAbsenceAcks({ volunteerId: "v1", shifts: [shift("s2", "2031-03-10")], absences: [{ ...absence, untilDay: "2031-03-20" }], acks: [key] })
    expect(moved.missing).toHaveLength(1)
  })

  it("finds the absence of a day, and says a one-day absence by its day", () => {
    expect(absenceOn("2031-03-12", [absence])).toBe(absence)
    expect(absenceOn("2031-03-16", [absence])).toBeNull()
    expect(absenceDetail(fit, { id: "a", fromDay: "2031-03-11", untilDay: "2031-03-11" })).toBe("Absence déclarée le mardi 11 mars")
  })

  it("names what the box allows, about the person", () => {
    expect(ackLabel(fit, "Aline", "accept", "absent")).toBe("Accepter quand même\u00a0: je sais qu'Aline a déclaré une absence ce jour-là")
    expect(ackLabel(fit, "Nadia")).toBe("Ajouter quand même\u00a0: je sais que Nadia n'a pas indiqué être disponible à ces heures")
  })
})

describe("the activity log of a placement during an absence", () => {
  it("says the absence's days and the action, never more", () => {
    expect(absenceAckEvidenceText(textsOf("eventLogEntries"), { v: 1, via: "manual_add", absenceId: "abs-1", fromDay: "2031-03-10", untilDay: "2031-03-15", day: "2031-03-11" })).toMatch(/^absence déclarée du 10 mars au 15 mars/)
    expect(absenceAckEvidenceText(textsOf("eventLogEntries"), { v: 1, via: "accept", fromDay: "2031-03-11", untilDay: "2031-03-11" })).toBe("absence déclarée le 11 mars (acceptation d'une demande)")
    expect(absenceAckEvidenceText(textsOf("eventLogEntries"), null)).toBeNull()
  })

  it("has a sentence for the entry, and a line for its evidence", () => {
    const changes = { shiftId: { from: "shift-1", to: "shift-1" }, absenceAck: { from: null, to: { v: 1, via: "manual_add", absenceId: "abs-1", fromDay: "2031-03-10", untilDay: "2031-03-15", day: "2031-03-11" } } }
    const labels = { "shift-1": { compact: "Caisse · 11/03 17:00–20:00", spoken: "Caisse, le 11 mars de 17:00 à 20:00" } } as never
    expect(describeEntry(textsOf("eventLogEntries"), { action: "registration.absence_acknowledged", actorLabel: "Léa", changes } as never, labels)).toMatch(/^Léa a confirmé l'affectation malgré une absence déclarée/)
    expect(describeChanges(textsOf("eventLogEntries"), changes as never, labels, "Registration")).toEqual([expect.stringMatching(/^pendant une absence déclarée\W+—\W+absence déclarée du 10 mars au 15 mars/)])
  })
})

describe("the email of a placement by the organiser", () => {
  const data = (duringAbsence: boolean[]) => ({
    volunteerName: "Lukas Meier", eventTitle: "Épicerie", orgSlug: "asso", organizationName: "Asso", organizerName: null, editToken: "tok",
    shifts: duringAbsence.map((d, i) => ({ roleName: "Caisse", date: `2031-03-1${i}`, startTime: "17:00", endTime: "20:00", ...(d ? { duringAbsence: true } : {}) })),
  })
  const render = (d: ReturnType<typeof data>) => renderRegistrationAddedByOrganizer({ kind: "registration_added_by_organizer", recipient: { email: "l@example.org", name: "Lukas" }, data: d } as never)

  it("marks a date during a declared absence, and says once what to do", () => {
    const one = render(data([true]))
    expect(one.text).toContain("(pendant ton absence)")
    expect(one.text).toContain("Une absence est notée pour toi ce jour-là. Si tu ne peux pas venir, annule ce créneau ou réponds à cet email.")
    expect(one.html).toContain("pendant ton absence")
    const several = render(data([false, true]))
    expect(several.text).toContain("aux dates marquées")
    expect(several.text.match(/pendant ton absence/g)).toHaveLength(1)
  })

  it("says nothing of absences otherwise", () => {
    expect(render(data([false])).text).not.toContain("absence")
  })
})
