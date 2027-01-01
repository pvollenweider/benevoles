import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import messages from "../../../messages/fr/public/event-page.json"
import schedule from "../../../messages/fr/public/event-schedule.json"
import { groupNoticeText, noShiftText, rollingWindowText, windowClosedText, windowUntilText } from "../event-page-texts"
import { registrationState } from "../registration-window"

// The sentences around the event page's schedule (messages/fr/public/event-page.json, #648).

const t = textsOf("eventPage")
const TZ = "Europe/Zurich"
const published = { publicStatus: "published", registrationsOpen: true }
const at = new Date("2026-06-30T21:59:00Z")

describe("registration window", () => {
  const closed = [
    registrationState({ ...published, registrationOpensAt: new Date("2026-06-01T16:00:00Z") }, new Date("2026-05-01T00:00:00Z")),
    registrationState({ ...published, registrationClosesAt: at }, new Date("2026-07-02T00:00:00Z")),
    registrationState({ ...published, registrationsOpen: false }),
    registrationState({ ...published, publicStatus: "draft" }),
  ]
  it("says why registrations are closed", () => {
    expect(closed.map((s) => s.open ? "" : s.reason)).toEqual(["not_yet", "ended", "closed", "not_published"])
    expect(closed.map((state) => windowClosedText(state, TZ, t))).toEqual([
      "Les inscriptions ouvrent le lundi 1er juin à 18h. Le planning est déjà consultable.",
      "Les inscriptions sont terminées. Si tu as déjà des créneaux, ton lien personnel reste valable.",
      "Les inscriptions sont fermées pour le moment. Si tu as déjà des créneaux, ton lien personnel reste valable.",
      "Cet événement n'accepte pas d'inscription.",
    ])
    expect(windowClosedText(registrationState(published), TZ, t)).toBeNull()
  })
  it("says until when while open with a closing time", () => {
    expect(windowUntilText(registrationState({ ...published, registrationClosesAt: at }, new Date("2026-06-10T00:00:00Z")), TZ, t)).toBe("Inscriptions ouvertes jusqu'au mardi 30 juin à 23h59.")
    expect(windowUntilText(registrationState(published), TZ, t)).toBeNull()
    expect(windowUntilText(closed[1], TZ, t)).toBeNull()
  })
  it("says how far ahead shifts open, only when dates are held back", () => {
    expect(rollingWindowText(null, t)).toBeNull()
    expect(rollingWindowText({ weeks: 6, hiddenFrom: null }, t)).toBeNull()
    expect(rollingWindowText({ weeks: 6, hiddenFrom: "2027-04-13" }, t)).toBe("Les créneaux ouvrent 6 semaines à l'avance : les suivants, à partir du mardi 13 avril, s'ouvriront au fil des jours.")
    expect(rollingWindowText({ weeks: 1, hiddenFrom: "2027-04-13" }, t)).toMatch(/^Les créneaux ouvrent 1 semaine à l'avance/)
  })
})

describe("group links", () => {
  it("says when the filter can't apply", () => {
    expect(groupNoticeText({ kind: "unknown" }, t)).toBe("Ce lien de groupe n'existe plus : tous les postes de l'événement sont affichés.")
    expect(groupNoticeText({ kind: "empty", code: "abcd2345", name: "Amicale des pompiers" }, t)).toBe("Les postes du lien « Amicale des pompiers » ne sont plus au planning : tous les postes de l'événement sont affichés.")
    expect(groupNoticeText({ kind: "none" }, t)).toBeNull()
    expect(groupNoticeText({ kind: "filtered", code: "abcd2345", name: "Fanfare", roleNames: ["Bar"], hideFull: false }, t)).toBeNull()
  })
  it("says which group the page is for, and what the button changed", () => {
    expect(t("group.line", { name: "Amicale des pompiers", count: 2 })).toBe("Lien « Amicale des pompiers » : seuls ses 2 postes sont affichés.")
    expect(t("group.line", { name: "Fanfare", count: 1 })).toBe("Lien « Fanfare » : seul son poste est affiché.")
    expect(t("group.only", { name: "Fanfare" })).toBe("Seuls les postes du lien « Fanfare » sont affichés.")
    expect(t("group.backToGroup", { name: "Fanfare" })).toBe("Revenir aux postes de « Fanfare »")
  })
})

describe("the choice of shifts", () => {
  it("counts the new shifts in one string", () => {
    expect([1, 2, 12].map((count) => t("continue", { count }))).toEqual(["Continuer (1 nouveau créneau)", "Continuer (2 nouveaux créneaux)", "Continuer (12 nouveaux créneaux)"])
  })
  it("says when everything is over rather than full", () => {
    const s = (status: string) => ({ status })
    expect(noShiftText([s("ended"), s("ended")], false, t)).toBe("Tous les créneaux sont terminés.")
    expect(noShiftText([s("ended")], true, t)).toBe("Tous les créneaux de ces postes sont terminés.")
    expect(noShiftText([s("ended"), s("full")], false, t)).toBe("Tous les créneaux sont complets.")
    expect(noShiftText([s("full")], true, t)).toBe("Tous les créneaux de ces postes sont complets.")
    expect(noShiftText([], false, t)).toBe("Tous les créneaux sont complets.")
  })
  it("words the refusal of one shift too many", () => {
    expect(t("roleLimit", { max: 2, role: "Loge" })).toBe("Au plus 2 créneaux « Loge » par personne : ce créneau n'est pas ajouté.")
    expect(t("roleLimit", { max: 1, role: "Loge" })).toBe("Au plus 1 créneau « Loge » par personne : ce créneau n'est pas ajouté.")
  })
  it("words the proposed shift", () => {
    const shift = "Bar, samedi 4 juillet, de 10 h à 12 h"
    expect(t("proposed.offer", { shift })).toBe(`On te propose ce créneau : ${shift}.`)
    expect(t("proposed.selected_waitlist", { shift: "Bar" })).toBe("Liste d'attente choisie : Bar. Continue pour confirmer ton inscription sur la liste d'attente.")
    expect(t("proposed.unavailable", { shift: "" })).toBe("Le créneau proposé n'est plus disponible. D'autres créneaux sont peut-être encore ouverts ci-dessous.")
  })
  it("counts the dates of a month", () => {
    expect(t("monthShown", { month: "Juin 2026", count: 1 })).toBe("Juin 2026 : 1 date affichée.")
    expect(t("monthShown", { month: "Juin 2026", count: 3 })).toBe("Juin 2026 : 3 dates affichées.")
  })
})

describe("the catalogue file", () => {
  const every = (node: unknown): string[] => typeof node === "string" ? [node] : Object.values(node as object).flatMap(every)
  it("says « tu », never « vous »", () => {
    expect(every(messages).filter((text) => /\b(?<!rendez-)(vous|votre|vos)\b/i.test(text))).toEqual([])
  })
  it("takes the labels it quotes from their own key", () => {
    // A quoted label written in the sentence would no longer match its button once translated.
    const labels = [messages.view.frise, messages.view.liste, messages.roster.switch, schedule.word.reserved]
    expect(every(messages).filter((text) => labels.some((label) => text.includes(`« ${label} »`)))).toEqual([])
  })
})
