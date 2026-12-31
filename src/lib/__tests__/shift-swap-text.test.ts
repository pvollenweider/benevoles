import { describe, expect, it } from "vitest"
import { swapMission, swapWhen } from "../shift-swap-text"
import { frenchTimes } from "../spoken-time-answer"

const bar = { roleName: "Bar", label: "Bar", date: "2030-07-04", startTime: "10:00", endTime: "12:00" }

// The states and sentences of the volunteer's card are tested in src/i18n/__tests__/shift-swaps-card.react.test.tsx.
describe("shift swap words (#1174)", () => {
  it("names the shift by poste and label, in words", () => {
    expect(swapMission(bar)).toBe("Bar")
    expect(swapMission({ ...bar, label: "Soir" })).toBe("Bar, Soir")
    expect(swapWhen(frenchTimes, bar)).toBe("jeudi 4 juillet, de 10h à 12h")
  })
})
