import { describe, expect, it } from "vitest"
import { MINIMUM_ALERT_CHOICES, minimumAlertDaysFrom, minimumAlertPlan, minimumAlertValue, type MinimumAlertShift } from "../minimum-alert"
import { renderMinimumAlert } from "../notifications/templates/minimum-alert"

const tz = "Europe/Zurich"
const day = (ymd: string) => new Date(`${ymd}T00:00:00Z`)
// Wednesday 14 October 2026, 10:00 in Zurich.
const MORNING = new Date("2026-10-14T08:00:00Z")

const shift = (over: Partial<MinimumAlertShift> = {}): MinimumAlertShift => ({
  id: "s", date: day("2026-10-16"), startTime: "20:00", capacity: 4, minVolunteers: 2, open: true, active: 1, alerted: false, ...over,
})
const plan = (s: MinimumAlertShift, now = MORNING, days = 2) => {
  const p = minimumAlertPlan([s], { days, now, timeZone: tz })
  return p.alert.length ? "alert" : p.forget.length ? "forget" : "nothing"
}

describe("minimumAlertPlan (#1924)", () => {
  it("alerts about a shift under its minimum, from N days before", () => {
    expect(plan(shift())).toBe("alert")
    expect(plan(shift({ date: day("2026-10-17") }))).toBe("nothing")
    expect(plan(shift({ date: day("2026-10-17") }), MORNING, 3)).toBe("alert")
    expect(plan(shift(), MORNING, 1)).toBe("nothing")
  })

  it("leaves out a shift at its minimum, without a minimum, closed or started", () => {
    expect(plan(shift({ active: 2 }))).toBe("nothing")
    expect(plan(shift({ minVolunteers: null, active: 0 }))).toBe("nothing")
    expect(plan(shift({ open: false }))).toBe("nothing")
    expect(plan(shift({ date: day("2026-10-14"), startTime: "09:59" }))).toBe("nothing")
    expect(plan(shift({ date: day("2026-10-14"), startTime: "10:30" }))).toBe("alert")
    // A minimum above the places is not one (effectiveMinimum).
    expect(plan(shift({ minVolunteers: 9 }))).toBe("nothing")
  })

  it("alerts once, then again only after the shift recovered or left the window", () => {
    expect(plan(shift({ alerted: true }))).toBe("nothing")
    expect(plan(shift({ alerted: true, active: 2 }))).toBe("forget")
    expect(plan(shift({ alerted: true, minVolunteers: null }))).toBe("forget")
    expect(plan(shift({ alerted: true, date: day("2026-10-30") }))).toBe("forget")
  })

  it("waits for the morning, except for a shift starting within 12 hours", () => {
    const night = new Date("2026-10-14T20:00:00Z") // 22:00 in Zurich
    expect(plan(shift(), night)).toBe("nothing")
    expect(plan(shift({ date: day("2026-10-15"), startTime: "07:00" }), night)).toBe("alert")
    expect(plan(shift({ date: day("2026-10-15"), startTime: "14:00" }), night)).toBe("nothing")
    expect(plan(shift(), new Date("2026-10-14T05:00:00Z"))).toBe("alert") // 07:00
    expect(plan(shift(), new Date("2026-10-14T04:59:00Z"))).toBe("nothing")
  })

  it("counts days in the organisation's zone", () => {
    // 23:30 UTC on the 14th is already the 15th in Zurich, still the 14th in Montréal.
    const now = new Date("2026-10-14T23:30:00Z")
    const s = shift({ date: day("2026-10-17") })
    expect(minimumAlertPlan([s], { days: 2, now, timeZone: "America/Toronto" }).alert).toHaveLength(0)
    expect(minimumAlertPlan([s], { days: 2, now: new Date("2026-10-15T06:00:00Z"), timeZone: tz }).alert).toHaveLength(1)
  })
})

describe("the setting's choices", () => {
  it("reads back what it saves, and anything else as no alert", () => {
    for (const c of MINIMUM_ALERT_CHOICES) expect(minimumAlertValue(minimumAlertDaysFrom(c.value))).toBe(c.value)
    expect(minimumAlertDaysFrom("7")).toBeNull()
    expect(minimumAlertValue(undefined)).toBe("")
  })
})

describe("renderMinimumAlert", () => {
  const item = { roleName: "Veille", label: "Veille", day: "vendredi 16 octobre", startTime: "20:00", endTime: "08:00", active: 1, requested: 0, minimum: 2 }
  const render = (items: unknown[]) => renderMinimumAlert({ kind: "minimum_alert", recipient: { email: "a@example.org" }, data: { eventId: "e1", eventTitle: "Accueil de nuit", items } })

  it("names the shift in the subject when there is only one", () => {
    const mail = render([item])
    expect(mail.subject).toBe("Il manque du monde vendredi 16 octobre : Veille — Accueil de nuit")
    expect(mail.text).toContain("- Veille, vendredi 16 octobre, 20:00–08:00 : 1 inscription confirmée pour un minimum de 2")
    expect(mail.text).toContain("/admin/events/e1/staffing")
  })

  it("shows requests apart and caps the list", () => {
    expect(render([{ ...item, active: 0, requested: 2 }]).text).toContain("aucune inscription confirmée pour un minimum de 2, 2 demandes à traiter")
    const many = render(Array.from({ length: 32 }, () => item))
    expect(many.subject).toBe("32 créneaux sous leur minimum — Accueil de nuit")
    expect(many.text).toContain("Et 2 autres créneaux, à voir sur la page.")
  })
})
