import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import fields from "../../../messages/fr/signup-fields.json"
import form from "../../../messages/fr/signup-form.json"
import { NO, YES } from "../event-questions"
import { NO_ANSWER_TEXT } from "../my-answers"
import { rosterSpokenName } from "../shift-roster-text"
import { answerNote } from "../public-timeline"
import { allowedOverlapText, birthDateText, gapText, sharedDataText, totalText } from "../signup-form-texts"
import { recapShifts, type RecapShiftInput } from "../signup-recap"

// The sentences of the sign-up form and its recap (#648).

const t = textsOf("signupForm")
const shift = (id: string, startTime: string, endTime: string): RecapShiftInput => ({ id, roleName: "Bar", label: id, date: "2026-07-04", startTime, endTime, status: "open", waitlistEnabled: false, minAge: null })

describe("the recap", () => {
  it("says what sits between two shifts", () => {
    expect(gapText({ kind: "overlap", minutes: 30 }, t)).toBe("Ces deux créneaux se chevauchent de 30 min : garde celui que tu préfères.")
    expect(gapText({ kind: "allowed_overlap", minutes: 120 }, t)).toBe("En même temps que le créneau suivant pendant 2 h.")
    expect(gapText({ kind: "back_to_back" }, t)).toBe("Enchaîné avec le suivant, sans pause.")
    expect(gapText({ kind: "break", minutes: 90 }, t)).toBe("Pause de 1 h 30 avant le suivant.")
    expect(gapText({ kind: "other_day" }, t)).toBeNull()
  })
  it("names an allowed overlap, then says what to do", () => {
    expect(allowedOverlapText({ kind: "held", minutes: 90, label: "Accueil" }, t)).toBe("Un de ces créneaux a lieu en même temps que ton créneau « Accueil » pendant 1 h 30.")
    expect(allowedOverlapText({ kind: "picked", minutes: 120, names: ["Accueil", "Buvette"] }, t)).toBe("« Accueil » et « Buvette » ont lieu en même temps pendant 2 h.")
    expect(allowedOverlapText({ kind: "picked", minutes: 60, names: ["Buvette", "Buvette"] }, t)).toBe("Deux créneaux « Buvette » ont lieu en même temps pendant 1 h.")
    expect(t("recap.advice", { team: "Les Amis du Parc" })).toBe("Tu peux quand même t'inscrire. Vérifie que tu peux faire les deux. Si quelqu'un te remplace, préviens Les Amis du Parc.")
  })
  it("counts the shifts and the time", () => {
    expect(totalText(recapShifts([shift("a", "10:00", "12:00")]), t)).toBe("1 créneau, 2 h au total")
    expect(totalText(recapShifts([shift("a", "10:00", "12:00"), shift("b", "14:00", "17:30")]), t)).toBe("2 créneaux, 5 h 30 au total")
    expect(totalText([], t)).toBe("0 créneau, 0 min au total")
  })
  it("lists the personal data that will be sent", () => {
    expect(sharedDataText({ requirePhone: false, phoneGiven: false, needsBirthDate: false, commentGiven: false }, t)).toBe("prénom et nom, adresse email. Rien d'autre.")
    expect(sharedDataText({ requirePhone: true, phoneGiven: false, needsBirthDate: true, commentGiven: true, answeredQuestions: ["Taille"] }, t))
      .toBe("prénom et nom, adresse email, numéro de téléphone, date de naissance (créneau avec âge minimum), ton commentaire, ta réponse à « Taille ». Rien d'autre.")
  })
  it("carries the answer a poste asks for (#962)", () => {
    const schedule = textsOf("eventSchedule")
    expect(answerNote({ reservedAnswer: { questionLabel: "Permis de conduire", answers: ["Oui", "En cours"] } }, schedule)).toBe("Réponse requise : Permis de conduire, Oui ou En cours")
    expect(answerNote({}, schedule)).toBeNull()
  })
})

describe("the form", () => {
  it("says why the birth date is asked, with the minimum ages when any", () => {
    expect(birthDateText([{ label: "Bar", minAge: 16 }, { label: "Caisse", minAge: 18 }], false, t)).toBe("Requis : Bar (16 ans min.), Caisse (18 ans min.)")
    expect(birthDateText([], true, t)).toBe("Requise : cet événement protège les moins de 18 ans (pauses et charge).")
    expect(birthDateText([{ label: "Bar", minAge: 16 }], true, t)).toBe("Requise : Bar (16 ans min.) ; cet événement protège aussi les moins de 18 ans (pauses et charge).")
  })
  it("asks the consent for this event and the next ones (#706)", () => {
    expect(t("consent", { word: "benevole" })).toBe("J'accepte que l'association qui organise cet événement utilise mes données pour gérer ses bénévoles, pour cet événement et les suivants.")
    expect(t("consent", { word: "membre" })).toBe("J'accepte que l'association qui organise cet événement utilise mes données pour organiser ma participation à cet événement et aux suivants.")
  })
  it("names the answers only when the event asks questions", () => {
    expect(form.session.noteWithAnswers).toContain("tes réponses")
    expect(form.session.note).not.toContain("réponses")
  })
})

describe("the catalogue files", () => {
  const every = (node: unknown): string[] => typeof node === "string" ? [node] : Object.values(node as object).flatMap(every)
  it("say « tu », never « vous », without inclusive writing", () => {
    expect([...every(form), ...every(fields)].filter((text) => /\b(vous|votre|vos)\b/i.test(text) || /\p{L}·(e|s|es)\b/u.test(text))).toEqual([])
  })
  it("say the same answers as the parts not converted yet", () => {
    // The stored answer is « Oui » or « Non » in every language; only its display follows the page.
    expect([fields.yes, fields.no, fields.noAnswer]).toEqual([YES, NO, NO_ANSWER_TEXT])
    expect(textsOf("signupFields")("visibility.spokenName", { name: "Aline", initial: "M" })).toBe(rosterSpokenName("Aline M."))
  })
})
