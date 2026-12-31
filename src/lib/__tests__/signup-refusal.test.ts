import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { checkAnswers } from "../event-questions"
import { describeSignupFailure } from "../form-errors"
import { refusalSentences } from "../signup-error-texts"
import {
  answersRefusal, busySignupRefusal, duplicateSignupRefusal, fullShift, minimumAgeRefusal, notOpenYetRefusal, overlapWithExisting, pastShiftRefusal,
  registrationWindowRefusal, requiredPhoneRefusal, reservedRoleRefusal, selectionOverlapRefusal, shiftShareStartedRefusal, staleLinkRefusal, unreadableFieldRefusal, type SignupRefusal,
} from "../signup-eligibility"
import { frenchRefusal, refusedAnswerMessages } from "../signup-refusal-answer"
import { orgTimeZone } from "../time-zone"
import type { SignupRefusalReason } from "../signup-refusal"
import { frenchWorkload } from "../workload-answer"

// #648, #1981: a refusal goes out as a code with its values, and as the French sentence the page
// says from that code: one text, read by one function.
const t = textsOf("signupErrors")
const tPage = textsOf("eventPage")
const tWorkload = textsOf("workload")
const LABEL = `L'accueil <b> {x} "nord"`
const said = (r: SignupRefusal) => refusalSentences(r.body.refusal, t, tPage, tWorkload)?.join(" ")
const shift = (o: object = {}) => ({ label: LABEL, date: "2030-06-01", startTime: "10:00", endTime: "12:00", minAge: 18, ...o })
const organization = { timeZone: "Europe/Zurich" }
const role = (invite: object | null) => reservedRoleRefusal({ shifts: [{ roleName: LABEL }], reserved: new Map([[LABEL, ["vip"]]]), email: "a@b.ch", loadInvite: async () => invite as never })

describe("the page says what the server refused", () => {
  const cases: [string, () => SignupRefusal | null | Promise<SignupRefusal | null>, string][] = [
    ["not open yet", () => registrationWindowRefusal({ registrationOpensAt: "2099-06-01T16:30:00Z", organization }), "Les inscriptions ouvrent le lundi 1er juin à 18h30. Le planning est déjà consultable."],
    ["not open yet, without a time zone", () => registrationWindowRefusal({ registrationOpensAt: "2099-06-01T16:30:00Z", organization: {} }), "Les inscriptions ouvrent le lundi 1er juin à 18h30. Le planning est déjà consultable."],
    ["ended", () => registrationWindowRefusal({ registrationClosesAt: "2020-06-01T16:30:00Z", organization }), "Les inscriptions sont terminées. Si tu as déjà des créneaux, ton lien personnel reste valable."],
    ["closed", () => registrationWindowRefusal({ registrationsOpen: false, organization }), "Les inscriptions sont fermées pour le moment. Si tu as déjà des créneaux, ton lien personnel reste valable."],
    ["phone", () => requiredPhoneRefusal(true, ""), "Le téléphone est obligatoire pour cet événement."],
    ["full", () => fullShift("s1", LABEL), "Le créneau \"L'accueil <b> {x} \"nord\"\" est complet. Recharge la page."],
    ["over", () => pastShiftRefusal([shift({ date: "2020-06-01" })], new Date(), "Europe/Zurich"), "Le créneau \"L'accueil <b> {x} \"nord\"\" est terminé. Recharge la page."],
    ["started", () => shiftShareStartedRefusal(LABEL), "Le créneau \"L'accueil <b> {x} \"nord\"\" a déjà commencé. Recharge la page."],
    ["beyond the rolling window", () => notOpenYetRefusal(LABEL, "2030-06-08"), "Le créneau \"L'accueil <b> {x} \"nord\"\" n'est pas encore ouvert aux inscriptions : il ouvre le samedi 8 juin. Recharge la page."],
    ["two chosen shifts overlap", () => selectionOverlapRefusal([shift(), shift({ label: "Bar" })]), "Les créneaux \"L'accueil <b> {x} \"nord\"\" et \"Bar\" se chevauchent."],
    ["overlaps a held shift", () => overlapWithExisting(LABEL), "Ce créneau chevauche une inscription existante (L'accueil <b> {x} \"nord\")."],
    ["overlaps a shift that must not be named", () => overlapWithExisting(null), "Ce créneau chevauche une inscription existante."],
    ["reserved role, no invitation", () => role(null), "Le poste « L'accueil <b> {x} \"nord\" » est réservé aux membres invités : utilise le lien personnel reçu par email."],
    ["reserved role, invited", () => role({ volunteer: { email: "a@b.ch", tags: [], active: true } }), "Le poste « L'accueil <b> {x} \"nord\" » est réservé à certains membres, et ton invitation n'y donne pas accès."],
    ["birth date missing", () => minimumAgeRefusal([shift(), shift({ label: "Bar", minAge: 16 })], undefined), "Date de naissance requise pour : L'accueil <b> {x} \"nord\" (18 ans min.), Bar (16 ans min.)."],
    ["too young", () => minimumAgeRefusal([shift()], "2020-01-01"), "Le créneau « L'accueil <b> {x} \"nord\" » est ouvert à partir de 18 ans."],
    ["duplicate", duplicateSignupRefusal, "Cette adresse a déjà une inscription ou une place en liste d'attente pour l'un de ces créneaux. Si c'est la tienne, le lien pour gérer tes inscriptions est dans ton email de confirmation, et on essaie de te le renvoyer (trois fois par heure au plus). Vérifie ta boîte de réception et les courriers indésirables."],
    ["replaced link", staleLinkRefusal, "Le lien avec lequel tu t'inscris ne fonctionne plus : il a été remplacé. Rien n'a été enregistré."],
    ["busy", busySignupRefusal, "Plusieurs inscriptions sont en cours en même temps. Cette tentative n'a pas été enregistrée."],
    ["email the browser let through", () => unreadableFieldRefusal([["phone"], ["email"]]), "L'adresse email n'est pas valide (exemple : nom@domaine.ch)."],
    ["birth date", () => unreadableFieldRefusal([["birthDate"]]), "La date de naissance n'est pas valide. Vérifie l'année."],
    ["another field", () => unreadableFieldRefusal([["shiftIds", 0]]), "Certaines informations sont invalides."],
    ["refused answers", () => answersRefusal(checkAnswers([{ id: "a", label: LABEL, type: "text", options: [], required: true }, { id: "b", label: "Âge", type: "number", options: [], required: false }], { b: "1,5" })), "« L'accueil <b> {x} \"nord\" » est obligatoire. « Âge » : indique un nombre entier, sans virgule."],
  ]
  it.each(cases)("%s", async (_, refuse, sentence) => {
    const refusal = await refuse()
    expect(refusal!.body.refusal).toBeDefined()
    expect(refusal!.body.error).toBe(sentence)
    expect(said(refusal!)).toBe(sentence)
  })

  it.each([
    [2, 2, 1, "Tu as déjà 2 créneaux « Loge », le maximum pour ce poste."],
    [1, 1, 1, "Tu as déjà 1 créneau « Loge », le maximum pour ce poste."],
    [2, 0, 3, "Au plus 2 créneaux « Loge » par personne : tu en as choisi 3, retires-en 1."],
    [1, 0, 2, "Au plus 1 créneau « Loge » par personne : tu en as choisi 2, retires-en 1."],
    [2, 1, 2, "Au plus 2 créneaux « Loge » par personne : tu en as déjà 1, tu peux en ajouter 1."],
  ])("a role limit: %i at most, %i held, %i asked", (max, held, asked, sentence) => {
    expect(frenchRefusal({ code: "roleLimit", role: "Loge", max, held, asked })).toBe(sentence)
  })

  it.each([
    ["tooManyAddress", "Trop de demandes pour cette adresse. Réessaie dans une heure."],
    ["tooMany", "Trop de tentatives. Réessaie dans quelques minutes."],
    ["unreadable", "Quelque chose n'a pas marché. Recharge la page, puis réessaie."],
    ["notFound", "Événement introuvable"],
    ["invalidShifts", "Un ou plusieurs créneaux sont invalides ou fermés. Recharge la page."],
    ["charter", "Coche « J'ai lu et j'accepte la convention des bénévoles », puis confirme à nouveau. Si la case n'apparaît pas, recharge la page."],
  ] as const)("the sign-up route's own refusal: %s", (code, sentence) => {
    expect(frenchRefusal({ code })).toBe(sentence)
  })
})

describe("refused answers", () => {
  it.each([
    ["text", "x".repeat(201), {}, "« Taille » : 200 caractères au plus."], ["yesno", "peut-être", {}, "« Taille » : réponds oui ou non."],
    ["single", "Z", {}, "« Taille » : choix inconnu."], ["number", "1,5", {}, "« Taille » : indique un nombre entier, sans virgule."],
    ["number", "9", { minValue: 1, maxValue: 3 }, "« Taille » : entre 1 et 3."], ["number", "1", { minValue: 2 }, "« Taille » : au moins 2."],
    ["number", "9", { maxValue: 3 }, "« Taille » : au plus 3."], ["text", "", { required: true }, "« Taille » est obligatoire."],
  ] as const)("%s, « %s »", (type, value, over, message) => {
    const check = checkAnswers([{ id: "q", label: "Taille", type, options: ["A"], required: false, ...over }], { q: value })
    expect(check.ok ? null : refusedAnswerMessages(check.errors)).toEqual([{ questionId: "q", message }])
  })
})

describe("answer conditions", () => {
  it("one sentence per refused shift, in order, also when the question is gone", () => {
    expect(refusalSentences({ code: "conditions", conditions: [{ question: "Permis", answers: ["Oui"] }, { question: null }] }, t, tPage, tWorkload)).toEqual([
      "Ce poste est réservé aux personnes qui répondent Oui à « Permis ».", "Ce poste est réservé selon la réponse à une question qui n’est plus disponible.",
    ])
  })
})

describe("what goes out with the sentence", () => {
  it("never names the held shift that must stay unnamed (#1145)", () => {
    expect(overlapWithExisting(null).body.refusal).toEqual({ code: "overlapHeld", shift: null })
  })

  it("a duplicate and a replaced link carry nothing but their code (AUTHZ-01)", () => {
    expect(duplicateSignupRefusal().body.refusal).toEqual({ code: "duplicate" })
    expect(staleLinkRefusal().body.refusal).toEqual({ code: "staleLink" })
  })

  it("the time zone is the one of the sentence", () => {
    expect(registrationWindowRefusal({ registrationsOpen: false, organization: {} })!.body.refusal).toMatchObject({ timeZone: orgTimeZone({}) })
  })
})

describe("describeSignupFailure", () => {
  const describe_ = (body: object, status = 409) => describeSignupFailure({ status, body }, t, tPage, tWorkload)

  it("says the code's text, not marked as French", () => {
    expect(describe_({ error: "Autre phrase.", refusal: { code: "busy" }, busy: true })).toMatchObject({ kind: "busy", message: busySignupRefusal().body.error })
    expect(describe_({ error: "Autre phrase.", refusal: { code: "busy" } }).french).toBeUndefined()
  })

  it("says a workload refusal with the page's text", () => {
    expect(describe_({ error: "Autre phrase.", code: "workload", refusal: { code: "workload", reason: "private" } }).message).toBe(frenchWorkload("refusal.private"))
  })

  it("falls back to the server's sentence, marked as French, for an unknown or absent code", () => {
    for (const refusal of [undefined, { code: "plus-tard" } as unknown as SignupRefusalReason]) expect(describe_({ error: "Une phrase.", refusal })).toMatchObject({ kind: "conflict", message: "Une phrase.", french: true })
  })

  it("a text of the page is never marked as French", () => {
    expect(describe_({}).french).toBeUndefined()
    expect(describeSignupFailure({ network: true }, t, tPage, tWorkload).french).toBeUndefined()
  })
})
