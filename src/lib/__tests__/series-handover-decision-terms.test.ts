import { describe, it, expect } from "vitest"
import { decisionKeepsTerms, readAcceptedTerms, type AcceptedDate } from "../series-handover"

// What an organiser's late decision may still apply (#1923, lot 5d-4, Codex option B).

const d = (id: string, day: string, over: Partial<AcceptedDate> = {}): AcceptedDate => ({ id, shiftId: `s-${id}`, day, startTime: "17:00", endTime: "20:00", ...over })
const accepted = { transfer: [d("a", "2099-03-03"), d("b", "2099-03-10"), d("c", "2099-03-17")] }
const TODAY = "2099-03-01"

describe("decisionKeepsTerms", () => {
  it("accepts the same dates", () => {
    expect(decisionKeepsTerms(accepted, { transfer: accepted.transfer, keptIds: [] }, TODAY)).toBe(true)
  })

  it("accepts a date gone past its deadline (now kept) and one whose day has come", () => {
    expect(decisionKeepsTerms(accepted, { transfer: [d("b", "2099-03-10"), d("c", "2099-03-17")], keptIds: ["a"] }, TODAY)).toBe(true)
    expect(decisionKeepsTerms(accepted, { transfer: [d("b", "2099-03-10"), d("c", "2099-03-17")], keptIds: [] }, "2099-03-03")).toBe(true)
  })

  it("accepts new dates later than every agreed one", () => {
    expect(decisionKeepsTerms(accepted, { transfer: [...accepted.transfer, d("e", "2099-03-24")], keptIds: [] }, TODAY)).toBe(true)
  })

  it("refuses a future agreed date that disappeared (cancelled)", () => {
    expect(decisionKeepsTerms(accepted, { transfer: [d("a", "2099-03-03"), d("c", "2099-03-17")], keptIds: [] }, TODAY)).toBe(false)
  })

  it("refuses a slot moved or with other hours", () => {
    expect(decisionKeepsTerms(accepted, { transfer: [d("a", "2099-03-03", { startTime: "18:00" }), d("b", "2099-03-10"), d("c", "2099-03-17")], keptIds: [] }, TODAY)).toBe(false)
    expect(decisionKeepsTerms(accepted, { transfer: [d("a", "2099-03-04"), d("b", "2099-03-10"), d("c", "2099-03-17")], keptIds: [] }, TODAY)).toBe(false)
  })

  it("refuses a new date inside the agreed range (a place confirmed meanwhile)", () => {
    expect(decisionKeepsTerms(accepted, { transfer: [...accepted.transfer, d("x", "2099-03-12")], keptIds: [] }, TODAY)).toBe(false)
  })
})

describe("readAcceptedTerms", () => {
  it("reads a snapshot and rejects anything else", () => {
    expect(readAcceptedTerms({ transfer: [d("a", "2099-03-03")] })).toEqual({ transfer: [d("a", "2099-03-03")] })
    expect(readAcceptedTerms(null)).toBeNull()
    expect(readAcceptedTerms({ transfer: [{ id: 1 }] })).toBeNull()
    expect(readAcceptedTerms("x")).toBeNull()
  })
})
