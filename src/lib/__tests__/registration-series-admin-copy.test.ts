// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, expect, it } from "vitest"
import {
  adminCommitText, adminCreatedMessage, adminOfferLine, adminOfferTitle, adminPreviewText, adminRemoveAheadLabel,
  adminSeriesActionLabel, adminSeriesLine, adminSlotHint, adminStopConfirmLabel, adminStoppedMessage, adminStopText,
} from "@/lib/registration-series-admin-copy"
import { frenchRhythm } from "../rhythm-answer"

const t = textsOf("organiserSeries")

const tue = { weekdays: [2], everyWeeks: 1, monthWeeks: [] }
const slot = { person: "Claire Martin", pattern: tue, roleName: "Caisse", startTime: "17:00", endTime: "20:00" }

describe("organiser's series copy (#1921)", () => {
  it("reads each line as one sentence", () => {
    expect(adminSeriesLine(t, frenchRhythm, { ...slot, untilDay: "2031-06-24", ahead: 8 })).toBe("Claire Martin, chaque mardi, Caisse 17:00–20:00, jusqu'au 24 juin 2031, 8 dates à venir")
    expect(adminOfferLine(t, frenchRhythm, { ...slot, firstDay: "2031-03-04" })).toBe("Claire Martin, chaque mardi, Caisse 17:00–20:00, à partir du 4 mars 2031")
    expect(adminSlotHint(t, frenchRhythm, slot)).toBe(" : Claire Martin, chaque mardi, Caisse 17:00–20:00")
  })

  it("names the action, the person and what the confirmation does", () => {
    expect(adminSeriesActionLabel(t, frenchRhythm, tue)).toBe("Inscrire chaque mardi")
    expect(adminOfferTitle(t, frenchRhythm, slot)).toBe("Inscrire chaque mardi : Claire Martin")
    expect(adminCommitText(t, frenchRhythm, slot, "2031-06-24")).toMatch(/^On inscrit Claire Martin chaque mardi de 17:00 à 20:00 \(Caisse\), jusqu'au 24 juin 2031\. .*sans validation.*email/)
    expect(adminPreviewText(t, { total: 4, free: 2, waiting: 1, full: 0, mine: 1 })).toBe("4 dates : 2 avec une place libre, 1 en liste d'attente, 1 où la personne est déjà inscrite.")
    expect(adminPreviewText(t, { total: 0, free: 0, waiting: 0, full: 0, mine: 0 })).toBe("Aucune date ouverte pour l'instant.")
  })

  it("says the result, and the wait when sign-ups are closed", () => {
    expect(adminCreatedMessage(t, "Karim Benali", { registered: 9, waiting: 1, requested: 0, refused: 0 }, false)).toBe("Série en place pour Karim Benali : 9 dates ajoutées, 1 en liste d'attente.")
    expect(adminCreatedMessage(t, "Karim Benali", { registered: 0, waiting: 0, requested: 0, refused: 0 }, true)).toContain("seront ajoutées à leur réouverture")
  })

  it("says what a stop keeps or removes, and the button follows the box", () => {
    const s = { person: "Claire Martin", ahead: 8, removable: 7 }
    expect(adminStopText(t, s, false)).toBe("Plus aucune date ne sera ajoutée pour Claire Martin. 8 dates à venir restent dans ses créneaux.")
    expect(adminStopText(t, s, true)).toBe("Plus aucune date ne sera ajoutée pour Claire Martin. 7 dates à venir seront retirées, 1 inscription en liste d'attente ou en demande restera.")
    expect(adminStopText(t, { ...s, ahead: 0, removable: 0 }, true)).toBe("Plus aucune date ne sera ajoutée pour Claire Martin.")
    expect(adminRemoveAheadLabel(t, 1)).toBe("Retirer aussi sa date à venir (la personne est prévenue par email)")
    expect(adminRemoveAheadLabel(t, 7)).toBe("Retirer aussi ses 7 dates à venir (la personne est prévenue par email)")
    expect(adminStopConfirmLabel(t, false, 7)).toBe("Arrêter la série")
    expect(adminStopConfirmLabel(t, true, 7)).toBe("Arrêter et retirer 7 dates")
    expect(adminStoppedMessage(t, "Claire Martin", { removed: 7, kept: 1 })).toBe("Série arrêtée pour Claire Martin : 7 dates retirées.")
    expect(adminStoppedMessage(t, "Claire Martin", { removed: 0, kept: 8 })).toBe("Série arrêtée pour Claire Martin. 8 dates à venir restent.")
  })
})

describe("people of the same name (#1921)", () => {
  it("are told apart by their address, the others by their name only", async () => {
    const { personLabels } = await import("@/lib/registration-series-admin-copy")
    const row = (volunteerId: string, firstName: string, email: string) => ({ volunteerId, volunteer: { firstName, lastName: "Martin", email } })
    const labels = personLabels([row("v1", "Claire", "c1@example.org"), row("v2", "Claire", "c2@example.org"), row("v3", "Paul", "p@example.org"), row("v1", "Claire", "c1@example.org")])
    expect(labels.get("v1")).toBe("Claire Martin (c1@example.org)")
    expect(labels.get("v2")).toBe("Claire Martin (c2@example.org)")
    expect(labels.get("v3")).toBe("Paul Martin")
  })
})
