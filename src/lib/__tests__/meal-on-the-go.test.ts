import { describe, it, expect } from "vitest"
import { textsOf } from "@/i18n/testing"
import { posteMealOnTheGo } from "../meal-on-the-go"

// #1171 lot 2: the poste panel reads and sets « repas sur le pouce possible » for all live shifts.
describe("posteMealOnTheGo", () => {
  const s = (roleName: string, mealOnTheGo: boolean, status = "open") => ({ roleName, mealOnTheGo, status })
  it("says all, none or some, cancelled shifts left out", () => {
    expect(posteMealOnTheGo([s("Bar", true), s("Bar", true), s("Scène", false)], "Bar")).toBe("all")
    expect(posteMealOnTheGo([s("Bar", true), s("Bar", false)], "Bar")).toBe("some")
    expect(posteMealOnTheGo([s("Bar", false), s("Bar", true, "cancelled")], "Bar")).toBe("none")
    expect(posteMealOnTheGo([], "Bar")).toBe("none")
  })
  it("names the button and the announcement in words", () => {
    const t = textsOf("posteSettings")
    expect(t("meal.name.some", { role: "Bar" })).toBe("Repas : sur certains créneaux, poste « Bar », repas sur le pouce possible")
    expect(t("meal.name.none", { role: "Bar" })).toBe("Repas : non, poste « Bar » sans repas sur le pouce")
    expect(t("meal.off", { role: "Bar" })).toBe("Poste « Bar » : repas sur le pouce retiré de tous ses créneaux.")
    // The accessible name starts with the visible words (Label in Name).
    for (const value of ["all", "some", "none"] as const) expect(t(`meal.name.${value}`, { role: "Bar" }).startsWith(t(`meal.button.${value}`))).toBe(true)
  })
})
