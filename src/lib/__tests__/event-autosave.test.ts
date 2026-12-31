// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { formatSavedAt, saveErrorText, saveFailure, shouldAnnounceSaved, visibleSaveText } from "../event-autosave"
import { textsOf } from "@/i18n/testing"

const t = textsOf("eventForm")
const consequence = "Les modifications ne sont pas enregistrées tant que cette valeur n'est pas corrigée."

describe("visibleSaveText", () => {
  it("is empty when idle", () => {
    expect(visibleSaveText(t, { kind: "idle" })).toBe("")
  })

  it("says Enregistrement… while saving", () => {
    expect(visibleSaveText(t, { kind: "saving" })).toBe("Enregistrement…")
  })

  it("says the saved time", () => {
    expect(visibleSaveText(t, { kind: "saved", at: "14h32" })).toBe("Modifications enregistrées à 14h32.")
  })

  it("says the modifications were not saved on error, without the reason", () => {
    expect(visibleSaveText(t, { kind: "error", reason: "server" })).toBe("Modifications non enregistrées.")
    expect(visibleSaveText(t, { kind: "error", reason: "network" })).toBe("Modifications non enregistrées.")
  })
})

describe("saveErrorText", () => {
  it("distinguishes a server refusal from a network failure", () => {
    expect(saveErrorText(t, "server")).toBe("Les modifications n'ont pas été enregistrées.")
    expect(saveErrorText(t, "network")).toBe("Connexion impossible : les modifications n'ont pas été enregistrées.")
  })
})

describe("formatSavedAt", () => {
  it("drops the minutes when they are round", () => {
    expect(formatSavedAt(new Date(2026, 0, 1, 9, 0))).toBe("9h")
  })

  it("pads the minutes otherwise", () => {
    expect(formatSavedAt(new Date(2026, 0, 1, 14, 32))).toBe("14h32")
    expect(formatSavedAt(new Date(2026, 0, 1, 14, 5))).toBe("14h05")
  })
})

// D11 (b): announce the first save after load, and the first after an error; later saves stay silent.
describe("shouldAnnounceSaved", () => {
  it("announces the first save ever, after load", () => {
    expect(shouldAnnounceSaved("idle", false)).toBe(true)
  })

  it("does not announce a later save following a silent one", () => {
    expect(shouldAnnounceSaved("saved", true)).toBe(false)
  })

  it("announces again after an error, even once a save has already been announced", () => {
    expect(shouldAnnounceSaved("error", true)).toBe(true)
  })

  it("would still announce a save coming right after an error even before any announcement", () => {
    expect(shouldAnnounceSaved("error", false)).toBe(true)
  })
})

describe("saveFailure (#1560)", () => {
  const general = { text: "Les modifications n'ont pas été enregistrées.", retry: true }

  it("shows the route's sentence for a refused value, then the consequence, without the retry", () => {
    expect(saveFailure(t, 400, { error: "La date de fin ne peut pas précéder la date de début." })).toEqual({
      text: "La date de fin ne peut pas précéder la date de début. Les modifications ne sont pas enregistrées tant que cette valeur n'est pas corrigée.",
      retry: false,
    })
  })

  it("shows a text-over-its-cap sentence as is, although it comes with details", () => {
    const sentence = "Message de rappel : 2000 caractères au maximum."
    expect(saveFailure(t, 400, { error: sentence, details: { fieldErrors: {} } })).toEqual({ text: `${sentence} ${consequence}`, retry: false })
  })

  it("never shows a sentence that lists field keys: the general refusal instead, without the retry", () => {
    const failure = saveFailure(t, 400, { error: "Données invalides (reminderMessage).", details: { fieldErrors: { reminderMessage: ["Too big"] } } })
    expect(failure).toEqual({ text: `Une valeur saisie est refusée : vérifiez les champs que vous venez de modifier. ${consequence}`, retry: false })
    expect(failure.text).not.toContain("reminderMessage")
  })

  it("keeps the general sentence and the retry for a 400 without a sentence", () => {
    expect(saveFailure(t, 400, {})).toEqual(general)
    expect(saveFailure(t, 400, { error: "   " })).toEqual(general)
    expect(saveFailure(t, 400, { error: { fieldErrors: {} } })).toEqual(general)
    expect(saveFailure(t, 400, null)).toEqual(general)
  })

  it("keeps the general sentence and the retry for a server failure, whatever its body says", () => {
    expect(saveFailure(t, 500, {})).toEqual(general)
    expect(saveFailure(t, 500, { error: "Internal Server Error" })).toEqual(general)
    expect(saveFailure(t, 502, "Bad Gateway")).toEqual(general)
  })

  it("does the same for a refusal that is not about a value (session expired, event gone)", () => {
    expect(saveFailure(t, 401, { error: "Non autorisé" })).toEqual(general)
    expect(saveFailure(t, 404, { error: "Non trouvé" })).toEqual(general)
  })
})
