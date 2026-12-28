// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import {
  customRuleKept,
  dayReminderPolicy,
  effectiveSeriesReminderMode,
  eveReminderGap,
  eveReminderUnavailable,
  eveRuleId,
  legacyReminderKept,
  parseSeriesReminderMode,
} from "../series-reminders"
import { SERIES_CALENDAR_HINT, SERIES_DEFAULT_HINT, seriesDefaultEveWarning, SERIES_REMINDER_OPTIONS, seriesReminderDone, seriesReminderHelp, seriesReminderLine } from "../registration-series-copy"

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
    expect(seriesReminderHelp("eve", true)).toMatch(/rappels automatiques sont coupés.*s'appliquera/)
    expect(seriesReminderDone("monthly", slot, true)).toBe("Choix enregistré (Caisse, 17:00–20:00).")
  })
  it("the recap email tells the default and where to change it", () => {
    expect(seriesReminderLine("none")).toMatch(/^Pas de rappel avant chaque date/)
    expect(seriesReminderLine("eve")).toMatch(/la veille/)
    expect(seriesReminderLine("monthly")).toMatch(/Vers le 25/)
  })
})

describe("eveReminderUnavailable (#1933)", () => {
  const rule = (id: string, unit: "hours" | "days", value: number, extra: { enabled?: boolean; archivedAt?: Date | null } = {}) => ({ id, unit, value, ...extra })

  it("without rules of its own, follows the organisation's J-1 switch", () => {
    expect(eveReminderUnavailable([], true)).toBe(false)
    expect(eveReminderUnavailable([], false)).toBe(true)
  })

  it("only archived rules count as none: the organisation's switch decides", () => {
    expect(eveReminderUnavailable([rule("a", "hours", 2, { archivedAt: new Date() })], false)).toBe(true)
    expect(eveReminderUnavailable([rule("a", "hours", 2, { archivedAt: new Date() })], true)).toBe(false)
  })

  it("with rules of its own, needs an active one from 12 to 36 hours", () => {
    expect(eveReminderUnavailable([rule("a", "days", 1)], false)).toBe(false)
    expect(eveReminderUnavailable([rule("a", "hours", 12)], false)).toBe(false)
    expect(eveReminderUnavailable([rule("a", "hours", 36)], false)).toBe(false)
    expect(eveReminderUnavailable([rule("a", "hours", 2), rule("b", "days", 7)], true)).toBe(true)
  })

  it("a disabled eve rule does not count", () => {
    expect(eveReminderUnavailable([rule("a", "days", 1, { enabled: false }), rule("b", "hours", 2)], true)).toBe(true)
  })
})

describe("texts when « la veille » sends nothing (#1933)", () => {
  const slot = { roleName: "Accueil", startTime: "14:00", endTime: "17:00" }

  it("the email line does not promise an email", () => {
    const line = seriesReminderLine("eve", true)
    expect(line).toMatch(/cet événement n'en envoie pas\. Pour ne pas oublier tes dates/)
    expect(line).not.toMatch(/Tu reçois/)
    expect(seriesReminderLine("none", true)).toBe(seriesReminderLine("none"))
  })

  it("the page help says no email will go, and keeps the choice", () => {
    expect(seriesReminderHelp("eve", false, true)).toMatch(/tu ne recevras donc pas ce rappel/)
    expect(seriesReminderHelp("monthly", false, true)).toBe(seriesReminderHelp("monthly"))
    // Reminders cut for the whole event: that message wins.
    expect(seriesReminderHelp("eve", true, true)).toBe(seriesReminderHelp("eve", true))
  })

  it("the saved status does not say « activé »", () => {
    expect(seriesReminderDone("eve", slot, false, true)).toBe("Choix enregistré (Accueil, 14:00–17:00). Cet événement n'envoie pas de rappel la veille.")
    expect(seriesReminderDone("eve", slot)).toMatch(/^Rappel la veille activé/)
  })

  it("the calendar hint points to the page's calendar card", () => {
    expect(SERIES_CALENDAR_HINT).toMatch(/« Mon calendrier »/)
  })
})

describe("organiser texts for the series default (#1933)", () => {
  it("the warning says no email goes, apart from the hint", () => {
    expect(seriesDefaultEveWarning("rules")).toMatch(/aucun rappel ne sera envoyé avec ce choix/)
    expect(seriesDefaultEveWarning("rules")).toMatch(/onglet Messages, section Rappels/)
    expect(seriesDefaultEveWarning("organisation")).toMatch(/réactivez le rappel J-1 dans Paramètres, puis Emails/)
    expect(SERIES_DEFAULT_HINT).not.toMatch(/Attention/)
  })
})

describe("eveReminderGap (#1933)", () => {
  it("names what to change", () => {
    expect(eveReminderGap([], false)).toBe("organisation")
    expect(eveReminderGap([], true)).toBeNull()
    expect(eveReminderGap([{ id: "a", unit: "hours", value: 2 }], true)).toBe("rules")
    expect(eveReminderGap([{ id: "a", unit: "days", value: 1 }], false)).toBeNull()
  })
})
