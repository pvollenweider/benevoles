// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { describe, it, expect } from "vitest"
import {
  seriesActionLabel, seriesDateState, seriesPreviewText, seriesSlotHint, seriesStopLabel, seriesStopText, seriesSummary, seriesTitle, seriesUntil, seriesCommitText,
  signupSeriesHint, signupSeriesNotice, readSignupSeriesOutcome,
} from "../registration-series-copy"

// The words of a series of dates on « Mes inscriptions » (#1921).

const tuesdays = { weekdays: [2], everyWeeks: 1, monthWeeks: [] }
const firstSaturday = { weekdays: [6], everyWeeks: 1, monthWeeks: [1] }

describe("series actions and title", () => {
  it("says the rhythm of the rule in the action, the stop and the title", () => {
    expect(seriesActionLabel(tuesdays)).toBe("Venir chaque mardi")
    expect(seriesStopLabel(tuesdays)).toBe("Ne plus venir chaque mardi")
    expect(seriesActionLabel({ ...tuesdays, everyWeeks: 2 })).toBe("Venir un mardi sur deux")
    expect(seriesActionLabel(firstSaturday)).toBe("Venir le 1er samedi du mois")
    expect(seriesTitle(tuesdays, "Caisse")).toBe("Chaque mardi · Caisse")
  })

  it("tells two offers of the same day apart for a screen reader", () => {
    expect(seriesSlotHint({ roleName: "Bar", startTime: "18:00", endTime: "22:00" })).toBe(" (Bar, 18:00–22:00)")
  })

  it("says what the confirmation does, with the year only when it is another one", () => {
    const now = new Date("2031-03-01T10:00:00Z")
    expect(seriesUntil("2031-06-30", now)).toBe("30 juin")
    expect(seriesUntil("2032-01-31", now)).toBe("31 janvier 2032")
    expect(seriesCommitText(tuesdays, { startTime: "17:00", endTime: "20:00", roleName: "Caisse" }, "2031-06-30").startsWith("On t'inscrit chaque mardi de 17:00 à 20:00 (Caisse), jusqu'au 30 juin")).toBe(true)
  })
})

describe("seriesPreviewText", () => {
  it("names only the parts that have dates", () => {
    expect(seriesPreviewText({ total: 12, free: 9, waiting: 2, full: 1, mine: 0 })).toBe("12 dates : 9 avec une place libre, 2 en liste d'attente, 1 complète.")
    expect(seriesPreviewText({ total: 3, free: 0, waiting: 0, full: 0, mine: 3 })).toBe("3 dates : 3 déjà dans tes créneaux.")
    expect(seriesPreviewText({ total: 1, free: 1, waiting: 0, full: 0, mine: 0 })).toBe("1 date : 1 avec une place libre.")
  })
  it("says when no date is open yet", () => {
    expect(seriesPreviewText({ total: 0, free: 0, waiting: 0, full: 0, mine: 0 })).toBe("Aucune date ouverte pour l'instant.")
  })
})

describe("seriesDateState", () => {
  const reg = (status: string, waitingPosition: number | null = null, volunteerIsMine = true) => ({ status, waitingPosition, volunteerIsMine })
  it("reads the registration as it is now", () => {
    expect(seriesDateState({ outcome: "registered", reason: null, registration: reg("active") })).toBe("Place confirmée")
    expect(seriesDateState({ outcome: "registered", reason: null, registration: reg("cancelled") })).toBe("Annulée")
    expect(seriesDateState({ outcome: "waiting", reason: null, registration: reg("waiting", 2) })).toBe("Liste d'attente · position 2")
    expect(seriesDateState({ outcome: "waiting", reason: null, registration: reg("active") })).toBe("Place confirmée")
    expect(seriesDateState({ outcome: "requested", reason: null, registration: reg("requested") })).toBe("Demande envoyée · en attente de réponse")
  })
  it("says why a date has no place, and a date swapped away", () => {
    expect(seriesDateState({ outcome: "refused", reason: "full", registration: null })).toBe("Pas de place : complet")
    expect(seriesDateState({ outcome: "refused", reason: "unknown", registration: null })).toBe("Pas de place : inscription impossible")
    expect(seriesDateState({ outcome: "registered", reason: null, registration: reg("active", null, false) })).toBe("Plus dans tes créneaux")
  })
})

describe("seriesSummary and seriesStopText", () => {
  it("summarises the card in words", () => {
    expect(seriesSummary([{ kind: "place" }, { kind: "place" }, { kind: "waiting" }, { kind: "refused" }])).toBe("2 places confirmées · 1 en liste d'attente · 1 sans place")
    expect(seriesSummary([{ kind: "place" }])).toBe("1 place confirmée")
  })
  it("says what stopping cancels and what stays, singular and plural", () => {
    expect(seriesStopText({ cancellable: 0, waitlisted: 0, kept: [], team: "Les Amis du Parc" })).toBe("Plus aucune date de la série ne sera ajoutée.")
    expect(seriesStopText({ cancellable: 1, waitlisted: 0, kept: [], team: "Les Amis du Parc" })).toBe("Plus aucune date ne sera ajoutée, et 1 prochaine date sera annulée.")
    expect(seriesStopText({ cancellable: 8, waitlisted: 2, kept: ["mardi 4 mars"], team: "Les Amis du Parc" }))
      .toBe("Plus aucune date ne sera ajoutée, et 8 prochaines dates seront annulées. Tu quittes la liste d'attente pour 2 dates. Reste mardi 4 mars : trop tard pour annuler en ligne, préviens Les Amis du Parc.")
  })
})

describe("seriesCreatedMessage and seriesStoppedMessage", () => {
  it("says what was recorded and what was stopped", async () => {
    const { seriesCreatedMessage, seriesStoppedMessage } = await import("../registration-series-copy")
    expect(seriesCreatedMessage({ registered: 9, waiting: 2, requested: 0, refused: 1 })).toBe("C'est noté : 9 dates ajoutées, 2 en liste d'attente, 1 sans place.")
    expect(seriesCreatedMessage({ registered: 1, waiting: 0, requested: 0, refused: 0 })).toBe("C'est noté : 1 date ajoutée.")
    expect(seriesStoppedMessage({ cancelled: 8, kept: [] })).toBe("Série arrêtée : 8 dates annulées.")
    expect(seriesStoppedMessage({ cancelled: 0, kept: ["2031-03-04"] })).toBe("Série arrêtée. 1 date reste dans tes créneaux.")
  })
})

describe("public form series copy (#1921)", () => {
  it("says the end date and how to stop", () => {
    expect(signupSeriesHint("2027-02-23", { now: new Date("2026-12-21T00:00:00Z") })).toBe(
      "Toutes les dates jusqu'au 23 février 2027, une inscription pour chaque date. Tu pourras arrêter quand tu veux depuis ta page.",
    )
  })

  it("says the series waits for an email when the address is not proven", () => {
    expect(signupSeriesHint("2027-02-23", { confirmByEmail: true, now: new Date("2026-12-21T00:00:00Z") })).toBe(
      "Toutes les dates jusqu'au 23 février 2027, une inscription pour chaque date. Tu la confirmeras depuis un email séparé. Tu pourras arrêter quand tu veux depuis ta page.",
    )
  })

  it("tells each outcome on the confirmation page", () => {
    expect(signupSeriesNotice(null)).toBeNull()
    expect(signupSeriesNotice(0)).toBe("Série en place : les prochaines dates seront ajoutées quand elles ouvrent.")
    expect(signupSeriesNotice(1)).toBe("Série en place : 1 autre date ajoutée, à retrouver sur ta page.")
    expect(signupSeriesNotice(8)).toBe("Série en place : 8 autres dates ajoutées, à retrouver sur ta page.")
    expect(signupSeriesNotice("pending")).toContain("confirmée par email")
    expect(signupSeriesNotice("link")).toContain("pas encore en place")
    expect(signupSeriesNotice("link")).toContain("second email")
  })

  it("reads back only what the form can set", () => {
    expect(readSignupSeriesOutcome("pending")).toBe("pending")
    expect(readSignupSeriesOutcome("link")).toBe("link")
    expect(readSignupSeriesOutcome("12")).toBe(12)
    expect(readSignupSeriesOutcome("-1")).toBeNull()
    expect(readSignupSeriesOutcome("<b>")).toBeNull()
    expect(readSignupSeriesOutcome(null)).toBeNull()
  })
})
