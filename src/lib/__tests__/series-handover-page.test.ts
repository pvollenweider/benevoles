import { describe, it, expect } from "vitest"
import {
  datesWithChanges, documentTitleFor, droppedSentence, keptSentence, previewSentences, profileErrorText, refusalText, refuseQuestion, slotLine,
} from "../series-handover-page"
import { textsOf } from "@/i18n/testing"
import { createTranslator } from "use-intl/core"
import { messagesFor } from "@/i18n/messages"
import frHandover from "../../../messages/fr/handover.json"

const t = textsOf("handover")
const tErrors = textsOf("signupErrors")
const tActivity = createTranslator({ locale: "fr", messages: messagesFor("fr", "activite"), namespace: "handover" }) as unknown as typeof t

// The words of the handover page (#1923, lot 5d-3b).

describe("series handover page words", () => {
  it("counts the dates in the heading, singular and plural", () => {
    expect(t("offer.dates", { count: 1 })).toBe("La date qui passerait à toi")
    expect(t("offer.dates", { count: 12 })).toBe("Les 12 dates qui passeraient à toi")
  })

  it("names the slot with its hours", () => {
    expect(slotLine({ roleName: "Bar", startTime: "18:00", endTime: "22:00" }, t)).toMatch(/^Bar, de 18.00 à 22.00$/)
  })

  it("asks before refusing with the holder's first name only", () => {
    expect(refuseQuestion("Thomas Weber", t)).toBe("Refuser la proposition\u00a0? Thomas recevra un email pour le savoir.")
    expect(refuseQuestion("  ", t)).toBe("Refuser la proposition\u00a0? La personne recevra un email pour le savoir.")
  })

  it("says what stays with the holder and what does not pass, or nothing", () => {
    expect(keptSentence([], "Thomas Weber", "2099-01-01", t)).toBeNull()
    expect(keptSentence(["2099-03-03"], "Thomas Weber", "2099-01-01", t)).toMatch(/^Le mardi 3 mars reste à Thomas Weber/)
    expect(droppedSentence([], "2099-01-01", t)).toBeNull()
    expect(droppedSentence(["2099-03-03", "2099-03-10"], "2099-01-01", t)).toMatch(/liste d'attente.*mardi 3 mars, mardi 10 mars\.$/)
  })

  it("says whether the handover waits for an organiser", () => {
    expect(previewSentences({ count: 1, holderName: "Thomas Weber", needsApproval: false }, t)).toEqual([
      expect.stringMatching(/^La date passe à toi, et l'inscription de Thomas /),
      "La passation se fait dès que tu acceptes.",
    ])
    expect(previewSentences({ count: 3, holderName: "Thomas Weber", needsApproval: true }, t)[1]).toMatch(/^La passation devra être validée/)
  })

  it("marks the dates that changed, in words", () => {
    expect(datesWithChanges(["2099-03-03", "2099-03-10"], ["2099-03-10", "2099-03-17"])).toEqual([
      { day: "2099-03-03", mark: "removed" },
      { day: "2099-03-10", mark: null },
      { day: "2099-03-17", mark: "new" },
    ])
  })

  it("falls back to a neutral refusal for an unknown reason, and titles each state", () => {
    expect(refusalText("nope" as never, t)).toBe("Cette proposition n'est plus possible.")
    // An activity (#2049) has no « poste »; its other reasons are the usual ones.
    expect(refusalText("reserved", t)).toBe("Ce poste est réservé à d'autres personnes.")
    expect(refusalText("reserved", tActivity)).toBe("Cette activité est réservée à d'autres personnes.")
    for (const reason of Object.keys(frHandover.refused) as (keyof typeof frHandover.refused)[]) expect(refusalText(reason, tActivity)).not.toMatch(/poste|mission|bénévole/)
    expect(refusalText("overlap", tActivity)).toBe(refusalText("overlap", t))
    expect(documentTitleFor("offer", t, "Thomas Weber")).toBe("Proposition de Thomas Weber")
    expect(documentTitleFor("gone", t)).toBe("Cette proposition est terminée")
  })
  it("says what to correct from its code, else the server's sentence", () => {
    expect(profileErrorText({ field: "phone", code: "phoneTooLong", max: 40, message: "x" }, t, tErrors)).toEqual({ text: "40 caractères au plus.", french: false })
    expect(profileErrorText({ questionId: "q", question: "Taille", problem: { code: "required" }, message: "x" }, t, tErrors)).toEqual({ text: "« Taille » est obligatoire.", french: false })
    expect(profileErrorText({ field: "phone", message: "Du serveur." }, t, tErrors)).toEqual({ text: "Du serveur.", french: true })
    expect(profileErrorText({ questionId: "q", message: "Du serveur." }, t, tErrors)).toEqual({ text: "Du serveur.", french: true })
  })
})
