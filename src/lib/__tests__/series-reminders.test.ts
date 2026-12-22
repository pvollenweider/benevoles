// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import {
  customRuleKept,
  dayReminderPolicy,
  effectiveSeriesReminderMode,
  eveRuleId,
  legacyReminderKept,
  parseSeriesReminderMode,
} from "../series-reminders"
import { SERIES_REMINDER_OPTIONS, seriesReminderDone, seriesReminderHelp, seriesReminderLine } from "../registration-series-copy"

const oneOff = { series: null }
const series = (reminderMode: string | null) => ({ series: { reminderMode } })

describe("series reminders (#1933)", () => {
  it("reads only known modes", () => {
    expect(parseSeriesReminderMode("eve")).toBe("eve")
    expect(parseSeriesReminderMode("weekly")).toBeNull()
    expect(parseSeriesReminderMode(null)).toBeNull()
  })

  it("the person's choice wins over the event default, quiet when neither is set", () => {
    expect(effectiveSeriesReminderMode("eve", "none")).toBe("eve")
    expect(effectiveSeriesReminderMode(null, "eve")).toBe("eve")
    expect(effectiveSeriesReminderMode(null, null)).toBe("none")
    expect(effectiveSeriesReminderMode("bogus", "bogus")).toBe("none")
  })

  it("Nathalie's Thursday, all in a quiet series: no reminder", () => {
    expect(dayReminderPolicy([series(null)], "none")).toBe("none")
    expect(dayReminderPolicy([series(null), series("none")], undefined)).toBe("none")
  })

  it("a one-off registration the same day keeps every reminder of the day", () => {
    expect(dayReminderPolicy([series("none"), oneOff], "none")).toBe("all")
    expect(dayReminderPolicy([oneOff], "none")).toBe("all")
    expect(dayReminderPolicy([{}], "none")).toBe("all")
  })

  it("one series asking for the eve is enough for the day", () => {
    expect(dayReminderPolicy([series("none"), series("eve")], "none")).toBe("eve")
    expect(dayReminderPolicy([series(null)], "eve")).toBe("eve")
  })

  it("a monthly digest replaces the per-date reminders", () => {
    expect(dayReminderPolicy([series("monthly")], "eve")).toBe("none")
  })

  it("an empty day is left to the usual path", () => {
    expect(dayReminderPolicy([], "none")).toBe("all")
  })

  it("legacy windows: everything, only J-1, or nothing", () => {
    expect(["j2", "j1", "dd"].map((k) => legacyReminderKept("all", k as "j1"))).toEqual([true, true, true])
    expect(["j2", "j1", "dd"].map((k) => legacyReminderKept("eve", k as "j1"))).toEqual([false, true, false])
    expect(["j2", "j1", "dd"].map((k) => legacyReminderKept("none", k as "j1"))).toEqual([false, false, false])
  })

  it("the rule closest to 24 h stands for the eve, the earlier one on a tie", () => {
    expect(eveRuleId([{ id: "a", hours: 2 }, { id: "b", hours: 48 }, { id: "c", hours: 20 }])).toBe("c")
    expect(eveRuleId([{ id: "late", hours: 22 }, { id: "early", hours: 26 }])).toBe("early")
    expect(eveRuleId([{ id: "h40", hours: 40 }, { id: "h30", hours: 30 }])).toBe("h30")
    expect(eveRuleId([{ id: "h12", hours: 12 }, { id: "h36", hours: 36 }])).toBe("h36")
    // No rule reads as the eve: nothing goes out rather than a reminder the person did not choose.
    expect(eveRuleId([{ id: "only", hours: 3 }])).toBeNull()
    expect(eveRuleId([{ id: "h2", hours: 2 }, { id: "d2", hours: 48 }])).toBeNull()
    expect(eveRuleId([{ id: "bad", hours: null }])).toBeNull()
    expect(eveRuleId([])).toBeNull()
  })

  it("custom rules: all kept, only the eve rule, or none", () => {
    const rules = [{ id: "j2", hours: 48 }, { id: "j1", hours: 24 }, { id: "h2", hours: 2 }]
    expect(rules.map((r) => customRuleKept("all", r.id, rules))).toEqual([true, true, true])
    expect(rules.map((r) => customRuleKept("eve", r.id, rules))).toEqual([false, true, false])
    expect(rules.map((r) => customRuleKept("none", r.id, rules))).toEqual([false, false, false])
  })
})

describe("series reminder copy (#1933)", () => {
  const slot = { roleName: "Caisse", startTime: "17:00", endTime: "20:00" }
  it("offers the three choices, says what each does, and names the slot once saved", () => {
    expect(SERIES_REMINDER_OPTIONS.map((o) => o.value)).toEqual(["none", "eve", "monthly"])
    expect(seriesReminderHelp("none")).toMatch(/agenda.*enregistré dès que tu le changes/)
    expect(seriesReminderHelp("eve")).toMatch(/la veille de chaque date/)
    expect(seriesReminderHelp("monthly")).toMatch(/Un seul email par mois/)
    expect(seriesReminderDone("eve", slot)).toBe("Rappel la veille activé (Caisse, 17:00–20:00).")
    expect(seriesReminderDone("monthly", slot)).toBe("Récapitulatif mensuel activé (Caisse, 17:00–20:00).")
    expect(seriesReminderDone("none", slot)).toBe("Rappels avant tes dates coupés (Caisse, 17:00–20:00).")
  })
  it("with the event's reminders off, the choice is kept without promising an email", () => {
    expect(seriesReminderHelp("eve", true)).toMatch(/coupé les rappels automatiques.*s'appliquera/)
    expect(seriesReminderDone("monthly", slot, true)).toBe("Choix enregistré (Caisse, 17:00–20:00).")
  })
  it("the recap email tells the default and where to change it", () => {
    expect(seriesReminderLine("none")).toMatch(/^Pas de rappel avant chaque date/)
    expect(seriesReminderLine("eve")).toMatch(/la veille/)
    expect(seriesReminderLine("monthly")).toMatch(/Vers le 25/)
  })
})
