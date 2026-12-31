import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import { acceptRequestRecap, bulkCancelCounts, bulkCancelRecap, bulkDeactivateMembersRecap, bulkDeleteMembersRecap, dayLabel, bulkLeaderRecap, bulkResendRecap, deactivateMemberRecap, broadcastRecap, prefillRecap, prefillNeedsConfirmation, deleteMilestoneRecap, deleteOrgRecap, deletePageRecap, toggleOrgRecap, deleteRoleRecap, deleteShiftRecap, shiftWhen, logLinkFor, remindInvitedRecap, removeLeaderRecap, unsavedRoleOrderRecap } from "../action-recap"
import { frenchTimes } from "../spoken-time-answer"

// Confirmation before sensitive actions (#379).
describe("action recaps", () => {
  it("cancel: people, emails, waitlist consequence, logged", () => {
    const r = bulkCancelRecap(textsOf("registrationConfirmations"), { registrations: 3, people: 3, withEmail: 2, waitlisted: 1 })
    expect(r.title).toBe("Retirer 3 bénévoles de leur créneau ?")
    expect(r.lines).toEqual([
      "3 inscriptions annulées. Les places sont libérées immédiatement.",
      "2 emails d'annulation envoyés, un par personne, avec le lien vers ses autres créneaux s'il lui en reste.",
      "1 personne sans adresse ne reçoit rien.",
      "1 place libérée sera proposée à la liste d'attente.",
      "L'action est journalisée : vous la retrouverez dans le journal de l'événement.",
      "Vous aurez 10 secondes pour annuler : rien n'est envoyé ni enregistré avant. Quitter la page valide le retrait.",
    ])
    expect(r.danger).toBe(true)
    expect(bulkCancelRecap(textsOf("registrationConfirmations"), { registrations: 1, people: 1, withEmail: 0, waitlisted: 0 }).lines[1]).toBe("Aucun email : personne n'a d'adresse.")
  })

  // #703: the recap announces exactly the emails cancelRegistrations queues.
  it("cancel: one email per person, only confirmed rows, the others said to stay as they are", () => {
    const row = (volunteer: string, status: string, email: string | null = `${volunteer}@x.ch`) => ({ status, volunteer: { id: volunteer, email } })
    const counts = bulkCancelCounts([
      row("v1", "active"), row("v1", "active"), // same person, two shifts: one email
      row("v2", "active", null), // no address: nothing
      row("v3", "waiting"), row("v4", "requested"), row("v5", "offered"), // not removed
    ])
    expect(counts).toEqual({ registrations: 3, people: 2, withEmail: 1, notConfirmed: 3, pendingConfirmation: 0 })
    const r = bulkCancelRecap(textsOf("registrationConfirmations"), { ...counts, waitlisted: 0 })
    expect(r.title).toBe("Retirer 2 bénévoles de leur créneau ?")
    expect(r.lines.slice(0, 4)).toEqual([
      "3 inscriptions annulées. Les places sont libérées immédiatement.",
      "1 email d'annulation envoyé, un par personne, avec le lien vers ses autres créneaux s'il lui en reste.",
      "1 personne sans adresse ne reçoit rien.",
      "3 inscriptions sélectionnées sont en liste d'attente, avec une place proposée ou en demande : elles restent telles quelles, sans email.",
    ])
    expect(bulkCancelRecap(textsOf("registrationConfirmations"), { ...bulkCancelCounts([row("v1", "active"), row("v3", "waiting")]), waitlisted: 0 }).lines[2])
      .toBe("1 inscription sélectionnée est en liste d'attente, avec une place proposée ou en demande : elle reste telle quelle, sans email.")
    for (const line of r.lines) expect(line).not.toMatch(/[·—]/)
  })

  it("leaders, resend, remind", () => {
    expect(bulkLeaderRecap(textsOf("registrationConfirmations"), { people: 2, withoutEmail: 1 }).lines).toContain("1 personne ignorée : pas d'adresse email.")
    expect(bulkLeaderRecap(textsOf("registrationConfirmations"), { people: 1, withoutEmail: 0 }).lines).toHaveLength(3)
    expect(bulkResendRecap(textsOf("registrationConfirmations"), { people: 4 }).title).toBe("Renvoyer leur lien personnel à 4 bénévoles ?")
    expect(remindInvitedRecap(textsOf("registrationConfirmations"), { people: 1 }).lines[0]).toBe("1 email de relance part dans les minutes qui suivent.")
    expect(remindInvitedRecap(textsOf("registrationConfirmations"), { people: 150 }).lines[0]).toBe("150 emails de relance partent dans les minutes qui suivent.")
    // #1105: who was emailed less than 48 hours ago gets nothing, said before the log line.
    expect(remindInvitedRecap(textsOf("registrationConfirmations"), { people: 2, recent: 1 }).lines.at(-2)).toBe("1 membre invité ou relancé il y a moins de 48 heures ne reçoit rien cette fois.")
    expect(remindInvitedRecap(textsOf("registrationConfirmations"), { people: 2, recent: 3 }).lines).toContain("3 membres invités ou relancés il y a moins de 48 heures ne reçoivent rien cette fois.")
  })

  it("remind: mentions declined members left out when there are any (#558)", () => {
    expect(remindInvitedRecap(textsOf("registrationConfirmations"), { people: 2 }).lines).toHaveLength(3)
    expect(remindInvitedRecap(textsOf("registrationConfirmations"), { people: 2, declined: 1 }).lines).toContain("1 membre ayant indiqué ne pas être disponible ne reçoit rien non plus.")
    expect(remindInvitedRecap(textsOf("registrationConfirmations"), { people: 2, declined: 2 }).lines).toContain("2 membres ayant indiqué ne pas être disponibles ne reçoivent rien non plus.")
  })

  it("member deactivation and leader removal", () => {
    expect(deactivateMemberRecap(textsOf("memberConfirmations"), "Zoé Roy")).toMatchObject({ title: "Désactiver Zoé Roy ?", danger: true, confirmLabel: "Désactiver" })
    expect(removeLeaderRecap(textsOf("planningConfirmations"), "Léa", "Bar").title).toBe("Retirer Léa des responsables de « Bar » ?")
  })

  it("milestone and page deletion", () => {
    expect(deleteMilestoneRecap(textsOf("eventConfirmations"), "Fermer les inscriptions")).toMatchObject({ title: "Supprimer le jalon « Fermer les inscriptions » ?", danger: true })
    expect(deletePageRecap(textsOf("eventConfirmations"), "Accès").title).toBe("Supprimer la page « Accès » ?")
  })

  it("organisation toggle, deletion and broadcast", () => {
    expect(toggleOrgRecap(textsOf("operatorConfirmations"), "Asso", true)).toMatchObject({ confirmLabel: "Désactiver", danger: true })
    expect(toggleOrgRecap(textsOf("operatorConfirmations"), "Asso", false)).toMatchObject({ confirmLabel: "Réactiver", danger: false })
    expect(deleteOrgRecap(textsOf("operatorConfirmations"), { name: "Asso", events: 2, volunteers: 1, admins: 3 }).lines[0]).toBe("Toutes ses données sont effacées : 2 événements, 1 membre, 3 organisateurs, inscriptions et journaux.")
    expect(broadcastRecap(textsOf("operatorConfirmations"), 1).title).toBe("Envoyer cette communication à 1 organisateur ?")
  })

  // #762: prefilling a product update from a version only asks when it would overwrite something.
  it("prefill: replaces the draft, asks only when a field has text", () => {
    expect(prefillRecap(textsOf("operatorConfirmations"), "2.5.0")).toEqual({
      title: "Remplacer le brouillon par les nouveautés de la version 2.5.0 ?",
      lines: ["L'objet et le contenu actuels sont remplacés. Rien n'est envoyé."],
      confirmLabel: "Remplacer le brouillon",
      danger: false,
    })
    expect(prefillNeedsConfirmation("", "")).toBe(false)
    expect(prefillNeedsConfirmation("  ", "\n ")).toBe(false)
    expect(prefillNeedsConfirmation("Objet", "")).toBe(true)
    expect(prefillNeedsConfirmation("", "Texte")).toBe(true)
  })

  // #587: in words, without the en dash read « tiret »; minutes and past midnight kept.
  it("formats the moment of a shift in words", () => {
    expect(shiftWhen(frenchTimes, "2026-07-04", "18:00", "23:00")).toBe("Samedi 4 juillet, de 18h à 23h")
    expect(shiftWhen(frenchTimes, "2026-07-04", "10:30", "12:15")).toBe("Samedi 4 juillet, de 10h30 à 12h15")
    expect(shiftWhen(frenchTimes, "2026-07-04", "22:00", "02:00")).toBe("Samedi 4 juillet, de 22h à 2h, jusqu'au lendemain")
    expect(shiftWhen(frenchTimes, "2026-07-04", "18:00", "23:00")).not.toMatch(/[–·]/)
  })

  it("shift and role deletion", () => {
    const s = deleteShiftRecap(textsOf("planningConfirmations"), { name: "Bar, Bar soir", when: "Samedi 4 juillet, de 18h à 23h", registered: 2 })
    expect(s.title).toBe("Supprimer le créneau « Bar, Bar soir » ?")
    expect(s.lines[0]).toBe("Samedi 4 juillet, de 18h à 23h.")
    expect(s.lines[1]).toBe("2 bénévoles inscrits : leurs inscriptions sont annulées et ils sont prévenus par email.")
    expect(deleteShiftRecap(textsOf("planningConfirmations"), { name: "Bar", when: "x", registered: 0 }).lines[1]).toBe("Personne n'est inscrit : aucun email.")
    expect(deleteRoleRecap(textsOf("planningConfirmations"), { role: "Bar", shifts: 3, registered: 1 }).lines[1]).toBe("1 bénévole inscrit : son inscription est annulée et il est prévenu par email.")
  })

  it("announces the undo window on a bulk removal", () => {
    expect(bulkCancelRecap(textsOf("registrationConfirmations"), { registrations: 2, people: 2, withEmail: 2, waitlisted: 0 }).lines.at(-1)).toMatch(/10 secondes pour annuler/)
  })

  it("links the log filtered from the action's day", () => {
    expect(logLinkFor("e1", new Date("2026-07-04T23:30:00Z"), "Europe/Zurich")).toBe("/admin/events/e1/log?since=2026-07-05")
    expect(logLinkFor("e1", new Date("2026-07-04T10:00:00Z"), "UTC")).toBe("/admin/events/e1/log?since=2026-07-04")
  })

  it("still exports dayLabel for its callers", () => {
    expect(dayLabel("2026-07-04")).toBe("Samedi 4 juillet")
  })

  // #582: no « inscrit·e », read « inscrit point e » by screen readers.
  it("accepting a request, without « ·e »", () => {
    const r = acceptRequestRecap(textsOf("registrationConfirmations"), { name: "Chloé Roy", shift: "Bar, Soir", hasEmail: true })
    expect(r.lines[0]).toBe("La demande de Chloé Roy sur « Bar, Soir » devient une inscription confirmée.")
    expect(r.lines.join(" ")).not.toMatch(/·/)
  })
})

describe("bulkDeactivateMembersRecap (#1307)", () => {
  it("is a simple, reversible confirmation that says how to reactivate", () => {
    expect(bulkDeactivateMembersRecap(textsOf("memberConfirmations"), 12)).toMatchObject({
      title: "Désactiver 12 membres ?",
      confirmLabel: "Désactiver",
      danger: false,
    })
    expect(bulkDeactivateMembersRecap(textsOf("memberConfirmations"), 12).lines.join(" ")).toContain("Vous pourrez les réactiver en affichant les inactifs")
    expect(bulkDeactivateMembersRecap(textsOf("memberConfirmations"), 1).title).toBe("Désactiver 1 membre ?")
    expect(bulkDeactivateMembersRecap(textsOf("memberConfirmations"), 1).lines.join(" ")).toContain("Vous pourrez le réactiver en affichant les inactifs")
  })
})

describe("unsavedRoleOrderRecap", () => {
  it("asks before dropping an unsaved poste order: a safe way back, then closing without saving", () => {
    const r = unsavedRoleOrderRecap(textsOf("planningConfirmations"))
    expect(r.title).toBe("L'ordre des postes n'est pas enregistré")
    expect(r.lead).toContain("« Enregistrer l'ordre »")
    expect(r.cancelLabel).toBe("Revenir aux postes")
    expect(r.confirmLabel).toBe("Fermer sans enregistrer")
    expect(r.danger).toBe(false)
    expect(r.lines).toEqual([])
  })
})

describe("bulkDeleteMembersRecap lead (#1307)", () => {
  it("announces the whole selection when nothing is known about registrations", () => {
    expect(bulkDeleteMembersRecap(textsOf("memberConfirmations"), 3).lead).toBe("3 fiches seront supprimées définitivement.")
    expect(bulkDeleteMembersRecap(textsOf("memberConfirmations"), 1, 0).lead).toBe("Cette fiche sera supprimée définitivement.")
  })

  it("says how many go and how many stay when some members have registrations", () => {
    expect(bulkDeleteMembersRecap(textsOf("memberConfirmations"), 2, 1).lead).toBe("1 fiche sera supprimée définitivement. 1 membre a des inscriptions et sera conservé.")
    expect(bulkDeleteMembersRecap(textsOf("memberConfirmations"), 10, 3).lead).toBe("7 fiches seront supprimées définitivement. 3 membres ont des inscriptions et seront conservés.")
  })

  it("never announces a deletion when every selected member will be kept", () => {
    expect(bulkDeleteMembersRecap(textsOf("memberConfirmations"), 2, 2).lead).toBe("Aucune fiche ne sera supprimée : les 2 membres sélectionnés ont des inscriptions.")
    expect(bulkDeleteMembersRecap(textsOf("memberConfirmations"), 1, 1).lead).toBe("Cette fiche ne sera pas supprimée : ce membre a des inscriptions.")
  })
})
