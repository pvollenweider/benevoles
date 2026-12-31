// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { seriesTitle, seriesUntil, type SeriesPattern } from "../registration-series-copy"
import {
  seriesActionText, seriesArrivalText, seriesCreatedText, seriesDateStateText, seriesPanelTexts, seriesPreviewSentence, seriesReminderDoneText, seriesReminderHelpText,
  seriesSlotText, seriesStopLabelText, seriesStoppedText, seriesStopSentence, seriesSummaryText, seriesTitleText,
} from "../series-texts"
import { OUTSIDE_VOLUNTEERING_LABEL } from "../outside-volunteering"
import { rhythmIn } from "../rhythm-texts"
import { frenchRhythm } from "../rhythm-answer"
import { describeWeekdays, type MonthWeek, type Weekday } from "../shift-recurrence"

// The sentences of a series of dates on « Mes inscriptions » (#1921, #648), chosen in the catalogue.

const t = textsOf("series")
const tRhythm = textsOf("rhythm")
const rhythmOf = rhythmIn((key, values) => tRhythm(key, values as never), "fr")
const form = textsOf("signupForm")
const emails = textsOf("seriesEmails")
const tuesdays = { weekdays: [2], everyWeeks: 1, monthWeeks: [] }
const slot = { roleName: "Caisse", startTime: "17:00", endTime: "20:00" }
const patterns = [tuesdays, { ...tuesdays, everyWeeks: 2 }, { weekdays: [6], everyWeeks: 1, monthWeeks: [1] }]

describe("the same words on the page, in the form, in the emails and for the organiser", () => {
  it("names the action, the stop, the title and the slot", () => {
    for (const p of patterns) {
      const rhythm = frenchRhythm(p)
      expect(seriesActionText(p, t, rhythmOf)).toBe(`Venir ${rhythm}`)
      expect(form("series.action", { rhythm })).toBe(`Venir ${rhythm}`)
      expect(emails("confirm.button", { rhythm })).toBe(`Confirmer : venir ${rhythm}`)
      expect(seriesStopLabelText(p, t, rhythmOf)).toBe(`Ne plus venir ${rhythm}`)
      expect(seriesTitleText(p, "Caisse", t, rhythmOf)).toBe(seriesTitle(frenchRhythm, p, "Caisse"))
    }
    expect(form("series.slot", { role: "Caisse", start: "17:00", end: "20:00" })).toBe("(Caisse, 17:00–20:00)")
  })

  it("says the hours in words on the card, where only a screen reader reads the slot", () => {
    expect(seriesSlotText(slot, t)).toBe("(Caisse, de 17h à 20h)")
    expect(seriesSlotText({ ...slot, startTime: "22:00", endTime: "02:00" }, t)).toBe("(Caisse, de 22h à 2h le lendemain)")
  })

  it("gives the same reason for a refused date", () => {
    for (const reason of ["full", "overlap", "role_limit", "workload", "minimum_age", "reserved", "assigned_only", "unknown", null]) {
      expect(seriesDateStateText({ outcome: "refused", reason, registration: null }, t).toLowerCase()).toBe(emails("state.refused", { reason: t(`reason.${reason && reason !== "unknown" ? reason as "full" : "other"}`) }))
    }
  })
})

describe("the sign-up panel", () => {
  it("says what the confirmation does, and why it opened only from the email", () => {
    const offer = { pattern: tuesdays, firstDay: "2031-03-04", ...slot }
    const texts = seriesPanelTexts(offer, true, t, rhythmOf, textsOf("replies"))
    expect(texts.title).toBe("Venir chaque mardi")
    expect(texts.confirm).toBe("M'inscrire chaque mardi")
    expect(texts.commit("2031-06-30")).toBe(`On t'inscrit chaque mardi de 17:00 à 20:00 (Caisse), jusqu'au ${seriesUntil("2031-06-30")}.`)
    expect(texts.intro).toBe("Tu l'as demandé en t'inscrivant pour le mardi 4 mars. Rien n'est réservé après cette date tant que tu ne confirmes pas.")
    expect(seriesPanelTexts(offer, false, t, rhythmOf, textsOf("replies")).intro).toBeUndefined()
  })

  it("previews only the parts that have dates", () => {
    expect(seriesPreviewSentence({ total: 12, free: 9, waiting: 2, full: 1, mine: 0 }, t)).toBe("12 dates : 9 avec une place libre, 2 en liste d'attente, 1 complète.")
    expect(seriesPreviewSentence({ total: 3, free: 0, waiting: 0, full: 0, mine: 3 }, t)).toBe("3 dates : 3 déjà dans tes créneaux.")
    expect(seriesPreviewSentence({ total: 1, free: 1, waiting: 0, full: 0, mine: 0 }, t)).toBe("1 date : 1 avec une place libre.")
    expect(seriesPreviewSentence({ total: 0, free: 0, waiting: 0, full: 0, mine: 0 }, t)).toBe("Aucune date ouverte pour l'instant.")
  })

  it("says what was recorded, « 0 dates » included", () => {
    expect(seriesCreatedText({ registered: 9, waiting: 2, requested: 0, refused: 1 }, t)).toBe("C'est noté : 9 dates ajoutées, 2 en liste d'attente, 1 sans place.")
    expect(seriesCreatedText({ registered: 1, waiting: 0, requested: 0, refused: 0 }, t)).toBe("C'est noté : 1 date ajoutée.")
    expect(seriesCreatedText({ registered: 0, waiting: 0, requested: 3, refused: 0 }, t)).toBe("C'est noté : 0 dates ajoutées, 3 sur validation.")
  })

  it("tells why nothing opens from the email's link, and where when it opens without focus", () => {
    expect(seriesArrivalText({ kind: "open", registrationId: "r1" }, true, t)).toBeNull()
    expect(seriesArrivalText({ kind: "open", registrationId: "r1" }, false, t)).toContain("ouverte plus bas")
    expect(seriesArrivalText({ kind: "in_place" }, true, t)).toContain("déjà en place")
    expect(seriesArrivalText({ kind: "gone" }, true, t)).toContain("n'est plus proposée")
  })
})

describe("the series card", () => {
  const reg = (status: string, waitingPosition: number | null = null, volunteerIsMine = true) => ({ status, waitingPosition, volunteerIsMine })
  const state = (outcome: string, registration: ReturnType<typeof reg> | null) => seriesDateStateText({ outcome, reason: null, registration }, t)
  it("reads each date as it is now", () => {
    expect(state("registered", reg("active"))).toBe("Place confirmée")
    expect(state("registered", reg("cancelled"))).toBe("Annulée")
    expect(state("waiting", reg("waiting", 2))).toBe("Liste d'attente · position 2")
    expect(state("waiting", reg("active"))).toBe("Place confirmée")
    expect(state("requested", reg("requested"))).toBe("Demande envoyée · en attente de réponse")
    expect(state("registered", reg("active", null, false))).toBe("Plus dans tes créneaux")
  })

  it("sums up the dates in words", () => {
    expect(seriesSummaryText(["place", "place", "waiting", "refused"], t)).toBe("2 places confirmées · 1 en liste d'attente · 1 sans place")
    expect(seriesSummaryText(["place"], t)).toBe("1 place confirmée")
  })

  it("says what stopping cancels and what stays, singular and plural", () => {
    const team = "Les Amis du Parc"
    expect(seriesStopSentence({ cancellable: 0, waitlisted: 0, kept: [], team }, t)).toBe("Plus aucune date de la série ne sera ajoutée.")
    expect(seriesStopSentence({ cancellable: 1, waitlisted: 0, kept: [], team }, t)).toBe("Plus aucune date ne sera ajoutée, et 1 prochaine date sera annulée.")
    expect(seriesStopSentence({ cancellable: 8, waitlisted: 2, kept: ["mardi 4 mars"], team }, t))
      .toBe("Plus aucune date ne sera ajoutée, et 8 prochaines dates seront annulées. Tu quittes la liste d'attente pour 2 dates. Reste mardi 4 mars : trop tard pour annuler en ligne, préviens Les Amis du Parc.")
    expect(seriesStoppedText({ cancelled: 8, kept: [] }, t)).toBe("Série arrêtée : 8 dates annulées.")
    expect(seriesStoppedText({ cancelled: 0, kept: ["2031-03-04"] }, t)).toBe("Série arrêtée. 1 date reste dans tes créneaux.")
  })

  it("says what each reminder choice does, and names the slot once saved (#1933)", () => {
    const on = { ...slot, remindersOff: false, eveUnavailable: false }
    expect(seriesReminderHelpText("none", on, t)).toMatch(/agenda.*enregistré dès que tu le changes/)
    expect(seriesReminderHelpText("eve", on, t)).toMatch(/la veille de chaque date/)
    expect(seriesReminderHelpText("monthly", on, t)).toMatch(/Un seul email par mois/)
    expect(seriesReminderDoneText("eve", on, t)).toBe("Rappel la veille activé (Caisse, de 17h à 20h).")
    expect(seriesReminderDoneText("monthly", on, t)).toBe("Récapitulatif mensuel activé (Caisse, de 17h à 20h).")
    expect(seriesReminderDoneText("none", on, t)).toBe("Rappels avant tes dates coupés (Caisse, de 17h à 20h).")
  })

  it("never promises a reminder that will not go: the event's reminders off come first", () => {
    const off = { ...slot, remindersOff: true, eveUnavailable: true }
    const noEve = { ...slot, remindersOff: false, eveUnavailable: true }
    expect(seriesReminderHelpText("eve", off, t)).toMatch(/rappels automatiques sont coupés.*s'appliquera/)
    expect(seriesReminderDoneText("monthly", off, t)).toBe("Choix enregistré (Caisse, de 17h à 20h).")
    expect(seriesReminderHelpText("eve", noEve, t)).toMatch(/tu ne recevras donc pas ce rappel/)
    expect(seriesReminderHelpText("monthly", noEve, t)).toMatch(/Un seul email par mois/)
    expect(seriesReminderDoneText("eve", noEve, t)).toBe("Choix enregistré (Caisse, de 17h à 20h). Cet événement n'envoie pas de rappel la veille.")
  })
})

describe("the rhythm of a regular activity", () => {
  const written = (p: SeriesPattern) => describeWeekdays(p.weekdays as Weekday[], p.everyWeeks === 2 ? 2 : 1, p.monthWeeks as MonthWeek[])
  /** Every subset of `items`. */
  const subsets = (items: number[]) => Array.from({ length: 2 ** items.length }, (_, mask) => items.filter((_, i) => mask & (1 << i)))

  it("reads the same as in the event templates, whatever the days and the positions", () => {
    for (const weekdays of subsets([7, 1, 2, 3, 4, 5, 6])) for (const monthWeeks of subsets([-1, 1, 2, 3, 4])) for (const everyWeeks of [1, 2]) {
      const pattern = { weekdays, everyWeeks, monthWeeks }
      if (rhythmOf(pattern) !== written(pattern)) expect(rhythmOf(pattern), JSON.stringify(pattern)).toBe(written(pattern))
    }
    expect(rhythmOf({ weekdays: [6], everyWeeks: 1, monthWeeks: [-1, 1, 3] })).toBe("le 1er, le 3e et le dernier samedi du mois")
  })

  it("names a place outside volunteering as the organiser does", () => {
    expect(t("outsideVolunteering")).toBe(OUTSIDE_VOLUNTEERING_LABEL)
  })
})
