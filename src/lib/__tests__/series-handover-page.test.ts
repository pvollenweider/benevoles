import { describe, it, expect } from "vitest"
import {
  datesHeading, datesWithChanges, documentTitleFor, droppedSentence, keptSentence, previewSentences, refusalText, refuseQuestion, slotLine,
} from "../series-handover-page"
import { HANDOVER_REFUSAL_TEXT } from "../series-handover"

// The words of the handover page (#1923, lot 5d-3b).

describe("series handover page words", () => {
  it("counts the dates in the heading, singular and plural", () => {
    expect(datesHeading(1)).toBe("La date qui passerait à toi")
    expect(datesHeading(12)).toBe("Les 12 dates qui passeraient à toi")
  })

  it("names the slot with its hours", () => {
    expect(slotLine({ roleName: "Bar", startTime: "18:00", endTime: "22:00" })).toMatch(/^Bar, de 18.00 à 22.00$/)
  })

  it("asks before refusing with the holder's first name only", () => {
    expect(refuseQuestion("Thomas Weber")).toBe("Refuser la proposition\u00a0? Thomas recevra un email pour le savoir.")
    expect(refuseQuestion("  ")).toBe("Refuser la proposition\u00a0? La personne recevra un email pour le savoir.")
  })

  it("says what stays with the holder and what does not pass, or nothing", () => {
    expect(keptSentence([], "Thomas Weber", "2099-01-01")).toBeNull()
    expect(keptSentence(["2099-03-03"], "Thomas Weber", "2099-01-01")).toMatch(/^Le mardi 3 mars reste à Thomas Weber/)
    expect(droppedSentence([], "2099-01-01")).toBeNull()
    expect(droppedSentence(["2099-03-03", "2099-03-10"], "2099-01-01")).toMatch(/liste d'attente.*mardi 3 mars, mardi 10 mars\.$/)
  })

  it("says whether the handover waits for an organiser", () => {
    expect(previewSentences({ count: 1, holderName: "Thomas Weber", needsApproval: false })).toEqual([
      expect.stringMatching(/^La date passe à toi, et l'inscription de Thomas /),
      "La passation se fait dès que tu acceptes.",
    ])
    expect(previewSentences({ count: 3, holderName: "Thomas Weber", needsApproval: true })[1]).toMatch(/^La passation devra être validée/)
  })

  it("marks the dates that changed, in words", () => {
    expect(datesWithChanges(["2099-03-03", "2099-03-10"], ["2099-03-10", "2099-03-17"])).toEqual([
      { day: "2099-03-03", mark: "removed" },
      { day: "2099-03-10", mark: null },
      { day: "2099-03-17", mark: "new" },
    ])
  })

  it("falls back to a neutral refusal for an unknown reason, and titles each state", () => {
    expect(refusalText("nope" as never)).toBe("Cette proposition n'est plus possible.")
    // An activity (#2049) has no « poste »; its other reasons are the usual ones.
    expect(refusalText("reserved")).toBe("Ce poste est réservé à d'autres personnes.")
    expect(refusalText("reserved", "activite")).toBe("Cette activité est réservée à d'autres personnes.")
    for (const reason of Object.keys(HANDOVER_REFUSAL_TEXT) as (keyof typeof HANDOVER_REFUSAL_TEXT)[]) expect(refusalText(reason, "activite")).not.toMatch(/poste|mission|bénévole/)
    expect(refusalText("overlap", "activite")).toBe(refusalText("overlap"))
    expect(documentTitleFor("offer", "Thomas Weber")).toBe("Proposition de Thomas Weber")
    expect(documentTitleFor("gone")).toBe("Cette proposition est terminée")
  })
})
