import { describe, expect, it } from "vitest"
import { assistantDraftItems, draftAudience, draftAudienceLabel } from "../assistant-drafts-view"
import { textsOf } from "@/i18n/testing"

const tMsg = textsOf("targetedMessage")
const tWrite = textsOf("writeMessage")

// How the « Messages » page shows the drafts an assistant prepared (#1742, lot 4).

const choices = { roles: ["Bar"], shifts: [{ id: "s1", name: "Bar — sam. 20 juin, 17:00–21:00" }], sectors: [{ value: "sec1", label: "Restauration" }] }

describe("draftAudience", () => {
  it("keeps an audience the event still offers", () => {
    for (const a of [{ kind: "event" }, { kind: "waitlist" }, { kind: "invited_without_shift" }, { kind: "role", roleName: "Bar" }, { kind: "shift", shiftId: "s1" }, { kind: "sector", sectorId: "sec1" }]) {
      expect(draftAudience(tWrite, a, choices), JSON.stringify(a)).toEqual({ audience: a, gone: null })
    }
  })
  it("says which choice is gone, never falls back to everyone", () => {
    expect(draftAudience(tWrite, { kind: "shift", shiftId: "s9" }, choices)).toEqual({ audience: null, gone: expect.stringMatching(/^Le créneau choisi/) })
    expect(draftAudience(tWrite, { kind: "role", roleName: "Cuisine" }, choices)).toEqual({ audience: null, gone: expect.stringMatching(/^Le poste choisi/) })
    expect(draftAudience(tWrite, { kind: "sector", sectorId: "x" }, choices)).toEqual({ audience: null, gone: expect.stringMatching(/^Le secteur choisi/) })
    expect(draftAudience(tWrite, { kind: "everyone" }, choices).audience).toBeNull()
  })
})

describe("list items", () => {
  it("names the audience, the assistant, the dates in the organisation's zone, and the open one", () => {
    const d = { id: "d1", clientName: "Claude", subject: "Merci", message: "Bonjour", audience: { kind: "shift", shiftId: "s1" }, createdAt: new Date("2026-12-16T13:05:00Z"), expiresAt: new Date("2027-01-15T13:05:00Z") }
    expect(assistantDraftItems(tWrite, tMsg, [d, { ...d, id: "d2", audience: { kind: "shift", shiftId: "gone" } }], choices, "Europe/Zurich", "d2")).toEqual([
      { id: "d1", clientName: "Claude", subject: "Merci", message: "Bonjour", audienceLabel: "les bénévoles du créneau Bar — sam. 20 juin, 17:00–21:00", created: "16 déc., 14:05", expires: "15 janvier", open: false },
      expect.objectContaining({ id: "d2", audienceLabel: "à choisir : la sélection de l'assistant n'existe plus", open: true }),
    ])
    expect(draftAudienceLabel(tWrite, tMsg, { kind: "sector", sectorId: "sec1" }, choices)).toBe("les bénévoles du secteur « Restauration »")
  })
})
