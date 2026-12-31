import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import {
  decisionLead, decisionMessage, endedState, handoverButtonSuffix, handoverDatesText, handoverKeptText, handoverLead, handoverSlot, recipientLabel,
} from "../series-handover-admin-copy"

const t = textsOf("swapApprovals")

// The organisers' words for a series handover (#1923, lot 5d-4).

const h = {
  holderName: "Thomas Weber", recipientName: "Sofia Rossi", recipientEmail: "sofia.rossi@example.org",
  roleName: "Bar", startTime: "18:00", endTime: "22:00",
  transfer: ["2099-03-10", "2099-03-17", "2099-03-24"], keptDuringWait: [] as string[], lastDay: "2099-03-15",
}
const TODAY = "2099-03-01"
const flat = (s: string) => s.replace(/\u00a0/g, " ")

describe("series handover, organisers' words", () => {
  it("names both people, the address with the name once known", () => {
    expect(handoverLead(t, h)).toBe("Thomas Weber passe sa série à Sofia Rossi (sofia.rossi@example.org)")
    expect(recipientLabel({ recipientName: null, recipientEmail: "x@example.org" })).toBe("x@example.org")
  })

  it("writes the slot with « de … à », never a dash", () => {
    expect(handoverSlot(t, h)).toMatch(/^Bar, le mardi, de 18.00 à 22.00$/)
  })

  it("counts the dates and says what stays with the holder, in words", () => {
    expect(handoverDatesText(t, h, TODAY)).toBe("3 dates passeraient à Sofia Rossi, du mardi 10 mars au mardi 24 mars, puis les dates suivantes du créneau.")
    expect(handoverKeptText(t, h, TODAY)).toBeNull()
    expect(flat(handoverKeptText(t, { ...h, keptDuringWait: ["2099-03-03"] }, TODAY)!)).toBe("Attention : le mardi 3 mars reste à Thomas Weber, son délai d'annulation est passé pendant l'attente.")
  })

  it("makes each pair of buttons unique by people and slot", () => {
    expect(handoverButtonSuffix(t, h)).toMatch(/^, Thomas Weber à Sofia Rossi, Bar, le mardi, de 18.00 à 22.00$/)
  })

  it("puts the people and the count in the dialog's lead", () => {
    expect(decisionLead(t, h, true)).toMatch(/^Thomas Weber passe ses 3 dates à Sofia Rossi\. Toutes les règles/)
    expect(decisionLead(t, h, false)).toBe("Thomas Weber garde ses 3 dates, Sofia Rossi ne les reprend pas.")
    expect(flat(decisionLead(t, { ...h, transfer: [] }, true))).toBe("Plus aucune date ne passerait à Sofia Rossi : la validation n'aboutira pas.")
  })

  it("says each outcome, a refusal by the rules or an earlier decision never as a success", () => {
    expect(decisionMessage(t, h, { kind: "applied" })).toMatchObject({ ok: true })
    expect(decisionMessage(t, h, { kind: "declined" })).toMatchObject({ ok: true })
    expect(decisionMessage(t, h, { kind: "refused", reason: "absent" })).toEqual({ ok: false, text: expect.stringMatching(/Sofia Rossi a déclaré une absence/) })
    expect(decisionMessage(t, h, { kind: "gone" })).toMatchObject({ ok: false })
    expect(decisionMessage(t, h, null)).toMatchObject({ ok: false, text: expect.stringMatching(/rien n'a été fait/) })
  })

  it("names an ended state first, in words", () => {
    expect(endedState(t, "applied", null)).toBe("Faite")
    expect(endedState(t, "expired", "approval_expired")).toBe("Expirée sans décision de l'organisation")
    expect(endedState(t, "refused", "declined_by_organisation")).toBe("Refusée par l'organisation")
    expect(flat(endedState(t, "impossible", "full"))).toBe("Impossible : un des créneaux est complet")
  })
})
