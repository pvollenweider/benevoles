import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { deadlineMoment } from "../cancel-deadline"
import { frenchCancelDeadline } from "../cancel-deadline-answer"
import { cancelRefusedError } from "../cancel-deadline-text"
import { WITHDRAWABLE_STATUSES } from "../volunteer-withdraw"
import { cancelUntil, withdrawDoneText, withdrawFailureText, withdrawKind, withdrawWhen } from "../withdraw-texts"
import { frenchTimes } from "../spoken-time-answer"

const t = textsOf("withdrawal")
// The shift as /my receives it: the calendar day is an ISO timestamp at midnight UTC.
const bar = { label: "Bar", date: "2030-07-04T00:00:00.000Z", startTime: "10:00", endTime: "12:00" }
const strong = (text: unknown) => String(text)
const which = { shift: "Bar", ...withdrawWhen(bar, t) }
const values = { shift: "Bar", day: "jeudi 4 juillet 2030", time: "de 10h à 12h", event: "Fête" }

describe("the button and its confirmation", () => {
  it.each([
    ["active", "Annuler", "Annuler le créneau Bar, jeudi 4 juillet 2030, de 10h à 12h", "Confirmer l'annulation ?", "Tu veux annuler le créneau Bar du jeudi 4 juillet 2030, de 10h à 12h ?", "Oui, annuler"],
    ["requested", "Retirer ma demande", "Retirer ma demande pour le créneau Bar, jeudi 4 juillet 2030, de 10h à 12h", "Retirer ta demande ?", "Tu retires ta demande pour le créneau Bar du jeudi 4 juillet 2030, de 10h à 12h : la place qui t'était réservée est libérée.", "Oui, retirer"],
    ["waiting", "Quitter la liste d'attente", "Quitter la liste d'attente du créneau Bar, jeudi 4 juillet 2030, de 10h à 12h", "Quitter la liste d'attente ?", "Tu ne recevras plus de message si une place se libère sur le créneau Bar du jeudi 4 juillet 2030, de 10h à 12h.", "Oui, quitter"],
    ["offered", "Refuser la place", "Refuser la place proposée sur le créneau Bar, jeudi 4 juillet 2030, de 10h à 12h", "Refuser la place ?", "La place proposée sur le créneau Bar du jeudi 4 juillet 2030, de 10h à 12h, passe à la personne suivante, et tu quittes la liste d'attente.", "Oui, refuser"],
  ] as const)("say what is left: %s", (status, button, name, title, text, confirm) => {
    const kind = withdrawKind(status)
    expect([t(`${kind}.button`), t(`${kind}.name`, which), t(`${kind}.title`), t.markup(`${kind}.text`, { ...which, strong }), t(`${kind}.confirm`)]).toEqual([button, name, title, text, confirm])
  })

  it.each(WITHDRAWABLE_STATUSES)("every accessible name starts with the visible words: %s", (status) => {
    const kind = withdrawKind(status)
    const button = t(`${kind}.button`)
    for (const name of [t(`${kind}.name`, values), t(`${kind}.nameForEvent`, values)]) expect(name.startsWith(button)).toBe(true)
  })

  it("names the date in a series, and the event on the page of every registration", () => {
    expect(t.markup("active.textOnDay", { ...values, strong })).toBe("Tu veux annuler le créneau Bar du jeudi 4 juillet 2030, de 10h à 12h ? Seule cette date est annulée : la série continue.")
    expect(t("active.nameForEvent", values)).toBe("Annuler le créneau Bar, jeudi 4 juillet 2030, de 10h à 12h, pour Fête")
    expect(t.markup("active.textForEvent", { ...values, strong })).toBe("Tu veux annuler le créneau Bar du jeudi 4 juillet 2030, de 10h à 12h, pour Fête ?")
  })

  it("an unknown status reads as a place", () => expect(withdrawKind("other")).toBe("active"))
})

describe("the result", () => {
  it.each([
    ["active", "Créneau annulé : Bar, jeudi 4 juillet 2030, de 10h à 12h."],
    ["requested", "Demande retirée : Bar, jeudi 4 juillet 2030, de 10h à 12h."],
    ["waiting", "Tu as quitté la liste d'attente : Bar, jeudi 4 juillet 2030, de 10h à 12h."],
    ["offered", "Place refusée : Bar, jeudi 4 juillet 2030, de 10h à 12h. Elle passe à la personne suivante."],
  ])("says what was left: %s", (status, text) => expect(withdrawDoneText(status, bar, t)).toBe(text))

  it("says that a night shift ends the next day, before and after", () => {
    const night = { ...bar, startTime: "22:00", endTime: "02:00" }
    expect(t.markup("active.text", { shift: "Bar", ...withdrawWhen(night, t), strong })).toBe("Tu veux annuler le créneau Bar du jeudi 4 juillet 2030, de 22h à 2h le lendemain ?")
    expect(withdrawDoneText("active", night, t)).toBe("Créneau annulé : Bar, jeudi 4 juillet 2030, de 22h à 2h le lendemain.")
  })

  it("names the event when the page lists several, and reads minutes", () => {
    expect(withdrawDoneText("active", { ...bar, startTime: "18:30", endTime: "23:00" }, t, "Fête")).toBe("Créneau annulé : Bar, jeudi 4 juillet 2030, de 18h30 à 23h, pour Fête.")
  })
})

describe("a failure", () => {
  it("says whether something was cancelled and what to do", () => {
    expect(withdrawFailureText({ network: true }, t, "Les Amis")).toBe("La connexion a échoué : l'annulation n'a peut-être pas été enregistrée. Recharge la page pour vérifier.")
    expect(withdrawFailureText({ status: 404 }, t, "Les Amis")).toBe("Ce créneau était déjà annulé ou n'existe plus. Recharge la page pour voir tes inscriptions à jour.")
    expect(withdrawFailureText({ status: 429 }, t, "Les Amis")).toBe("Trop de tentatives : rien n'a été annulé. Réessaie dans une heure.")
    expect(withdrawFailureText({ status: 500 }, t, "Les Amis")).toBe("L'annulation n'a pas abouti : rien n'a été annulé. Réessaie dans un moment.")
  })

  it.each(["ended", "started", "deadline"] as const)("too late (%s): the same words as the server", (reason) => {
    expect(withdrawFailureText({ status: 409, reason, error: "other" }, t, "Les Amis")).toBe(cancelRefusedError(frenchCancelDeadline, reason))
  })

  it("a reason unknown here shows the server's sentence, else a general one", () => {
    expect(withdrawFailureText({ status: 409, reason: "new" as never, error: " Phrase du serveur. " }, t, "Les Amis")).toBe("Phrase du serveur.")
    expect(withdrawFailureText({ status: 409 }, t, "Les Amis")).toBe("Ce créneau ne peut plus être annulé en ligne : rien n'a été annulé. Préviens directement l'équipe.")
  })
})

it("the deadline reads as in the reminder emails", () => {
  const at = new Date("2026-07-02T08:00:00Z")
  expect(cancelUntil(at, "Europe/Zurich", t)).toBe("Tu peux annuler toi-même jusqu'au jeudi 2 juillet à 10:00.")
  expect(frenchCancelDeadline("until", { moment: deadlineMoment(frenchTimes, at, "Europe/Zurich"), team: "l'équipe" }).startsWith(cancelUntil(at, "Europe/Zurich", t))).toBe(true)
})

it("the message's hint counts, says who reads it and that no reason is needed", () => {
  expect(t("message.hint", { team: "Les Amis du Parc", length: "12", max: "300" })).toBe("Vu par Les Amis du Parc et les responsables du poste. Pas besoin de te justifier. 12/300 caractères.")
})
