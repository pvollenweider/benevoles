import { describe, it, expect } from "vitest"
import { isAddFormPerson, shiftsOfAddFormPerson, MEMBER_CHOICES_SHOWN, filterRegistrations, fmtHour, leaderRoleOptions, overlappingShiftIds, shiftsOfEmail, type ShiftRef } from "../registrations-list"
import { manualAddManyAnnouncement, charterAcceptanceLabel, cancelAnnouncement, leaderAnnouncement, registrationsSummary, resendAnnouncement } from "../registration-sentences"
import { chosenOverlapMessage, memberChoiceLabel, memberResultsSentence, addConflictMessage } from "../manual-add-text"
import { textsOf } from "@/i18n/testing"

const tAdd = textsOf("manualAdd")
const tReg = textsOf("registrationList")
const tCommon = textsOf("organiserCommon")

const shift = (id: string, over: Partial<ShiftRef> = {}): ShiftRef => ({
  id, roleName: "Bar", label: "Bar", date: "2030-06-01", startTime: "10:00", endTime: "12:00", capacity: 5, registrationCount: 0, ...over,
})
const reg = (id: string, s: ShiftRef, v: { id: string; first: string; last: string; email: string | null }) => ({
  id, shift: s, volunteer: { id: v.id, firstName: v.first, lastName: v.last, email: v.email },
})

const bar = shift("s-bar")
const accueil = shift("s-acc", { roleName: "Accueil", label: "Accueil", startTime: "11:00", endTime: "13:00" })
const late = shift("s-late", { startTime: "14:00", endTime: "16:00" })
const alice = { id: "v1", first: "Alice", last: "Martin", email: "alice@x.ch" }
const bob = { id: "v2", first: "Bob", last: "Durand", email: null }
const regs = [reg("r1", bar, alice), reg("r2", accueil, alice), reg("r3", late, bob)]

describe("filterRegistrations", () => {
  it("by name or email, case-insensitive", () => {
    expect(filterRegistrations(regs, { search: "MARTIN", role: "", shiftId: "" }).map((r) => r.id)).toEqual(["r1", "r2"])
    expect(filterRegistrations(regs, { search: "alice@", role: "", shiftId: "" })).toHaveLength(2)
  })

  it("ignores accents (#390)", () => {
    const zoe = { ...regs[0], id: "z", volunteer: { ...regs[0].volunteer, firstName: "Zoé", lastName: "Roy" } }
    expect(filterRegistrations([zoe], { search: "zoe", role: "", shiftId: "" }).map((r) => r.id)).toEqual(["z"])
    expect(filterRegistrations([zoe], { search: "Zoé", role: "", shiftId: "" })).toHaveLength(1)
  })

  it("by role and by shift, combined with search", () => {
    expect(filterRegistrations(regs, { search: "", role: "Accueil", shiftId: "" }).map((r) => r.id)).toEqual(["r2"])
    expect(filterRegistrations(regs, { search: "bob", role: "Bar", shiftId: "s-late" }).map((r) => r.id)).toEqual(["r3"])
    expect(filterRegistrations(regs, { search: "", role: "", shiftId: "" })).toHaveLength(3)
  })
})

describe("adding someone by hand", () => {
  it("finds the shifts of an email, normalized", () => {
    expect(shiftsOfEmail(regs, " ALICE@x.ch ")?.map((s) => s.id)).toEqual(["s-bar", "s-acc"])
    expect(shiftsOfEmail(regs, "nobody@x.ch")).toBeUndefined()
    expect(shiftsOfEmail(regs, "")).toBeUndefined()
  })

  it("explains a duplicate or an overlap", () => {
    const held = [bar]
    expect(addConflictMessage(tAdd, bar, held)).toContain("déjà inscrit à ce créneau")
    expect(addConflictMessage(tAdd, accueil, held)).toContain("plage horaire")
    expect(addConflictMessage(tAdd, late, held)).toBeNull()
    expect(addConflictMessage(tAdd, null, held)).toBeNull()
  })

  it("marks overlapping shifts, not the ones already held", () => {
    expect(overlappingShiftIds([bar, accueil, late], [bar])).toEqual(new Set(["s-acc"]))
    expect(overlappingShiftIds([bar, accueil], undefined)).toEqual(new Set())
  })
})

describe("leaders and announcements", () => {
  it("roles a volunteer can lead", () => {
    expect(leaderRoleOptions(regs, "v1")).toEqual(["Bar", "Accueil"])
  })

  it("formats hours", () => {
    expect(fmtHour("10:00")).toBe("10h")
    expect(fmtHour("09:30")).toBe("9h30")
  })

  it("bulk messages, singular and plural", () => {
    expect(cancelAnnouncement(tReg, 1, 0)).toBe("1 bénévole retiré.")
    expect(cancelAnnouncement(tReg, 2, 1)).toBe("2 bénévoles retirés, 1 échec.")
    expect(leaderAnnouncement(tReg, 2, 0, 1)).toBe("2 responsables ajoutés. 1 ignoré (pas d'email).")
    expect(leaderAnnouncement(tReg, 0, 3, 0)).toBe("3 échecs.")
    expect(resendAnnouncement(tReg, 1, 0)).toBe("Lien renvoyé à 1 bénévole.")
    expect(resendAnnouncement(tReg, 3, 2)).toBe("Lien renvoyé à 3 bénévoles, 2 échecs.")
  })

  // #555, #574: a registration added by hand is announced, with its shift spelt out, without
  // « ·e » or the middle dot that screen readers read aloud.
  it("manual addition, with or without a label distinct from the role", () => {
    expect(manualAddManyAnnouncement(tReg, "Chloé Roy", [bar])).toBe("Inscription de Chloé Roy ajoutée : Bar, sam. 1er juin, de 10h à 12h.")
    const soir = manualAddManyAnnouncement(tReg, "Chloé Roy", [shift("s", { label: "Soir", startTime: "18:30", endTime: "20:00" })])
    expect(soir).toBe("Inscription de Chloé Roy ajoutée : Bar, Soir, sam. 1er juin, de 18h30 à 20h.")
    expect(soir).not.toMatch(/·/)
  })

  it("sector leader designation, the same for everyone", () => {
    const text = tCommon("leader.designated.poste", { name: "Chloé Roy", role: "Bar" })
    expect(text).toBe("Chloé Roy est maintenant responsable de « Bar », invitation envoyée par email.")
    expect(text).not.toMatch(/·/)
  })

  it("sector leader removal, without « ·e »", () => {
    const text = tCommon("leader.removed.poste", { name: "Chloé Roy", role: "Bar" })
    expect(text).toBe("Chloé Roy n'est plus responsable de « Bar ».")
    expect(text).not.toMatch(/·/)
  })

  it("rows left by the filters, singular and plural", () => {
    expect(tReg("said.listed", { count: 0 })).toBe("0 inscription affichée")
    expect(tReg("said.listed", { count: 1 })).toBe("1 inscription affichée")
    expect(tReg("said.listed", { count: 2 })).toBe("2 inscriptions affichées")
  })
})

describe("undo window wording (#379)", () => {
  it("says how long is left and what cancelling keeps", () => {
    expect(tReg("said.held", { count: 3, seconds: 10 })).toBe("3 bénévoles seront retirés dans 10 secondes. « Annuler le retrait » pour les garder.")
    expect(tReg("said.held", { count: 1, seconds: 4 })).toBe("1 bénévole sera retiré dans 4 secondes. « Annuler le retrait » pour le garder.")
    expect(tReg("said.undone", { count: 2 })).toBe("Retrait annulé : les 2 bénévoles restent inscrits, aucun email envoyé.")
    expect(tReg("said.undone", { count: 1 })).toBe("Retrait annulé : le bénévole reste inscrit, aucun email envoyé.")
  })
})

// #582: the counts under the page heading, with real plurals and commas (no « (s) », no « · »).
describe("registrationsSummary", () => {
  it("active registrations alone, singular, plural and zero", () => {
    expect(registrationsSummary(tReg, { active: 0, waiting: 0, requested: 0 })).toBe("Aucune inscription active")
    expect(registrationsSummary(tReg, { active: 1, waiting: 0, requested: 0 })).toBe("1 inscription active")
    expect(registrationsSummary(tReg, { active: 3, waiting: 0, requested: 0 })).toBe("3 inscriptions actives")
  })

  it("adds the waiting list and the requests only when there are any", () => {
    expect(registrationsSummary(tReg, { active: 3, waiting: 2, requested: 1 })).toBe("3 inscriptions actives, 2 en liste d'attente, 1 demande à traiter")
    expect(registrationsSummary(tReg, { active: 1, waiting: 0, requested: 2 })).toBe("1 inscription active, 2 demandes à traiter")
    expect(registrationsSummary(tReg, { active: 0, waiting: 1, requested: 0 })).toBe("Aucune inscription active, 1 en liste d'attente")
  })

  it("has no middle dot nor bracketed plural", () => {
    expect(registrationsSummary(tReg, { active: 2, waiting: 2, requested: 2 })).not.toMatch(/[·()]/)
  })
})

describe("charterAcceptanceLabel (#569)", () => {
  const acceptedAt = new Date("2026-10-05T12:32:00Z")

  it("words the date and hour in the organization's time zone, and says the text is current", () => {
    expect(charterAcceptanceLabel(tReg, { acceptedAt, hash: "abc", currentHashes: ["abc"], timeZone: "Europe/Zurich" }))
      .toBe("Convention acceptée le 5 octobre 2026 à 14h32 (version en vigueur)")
  })

  it("does not depend on the viewer's zone: the same instant reads differently in another organization's zone", () => {
    expect(charterAcceptanceLabel(tReg, { acceptedAt, hash: "abc", currentHashes: ["abc"], timeZone: "America/New_York" }))
      .toBe("Convention acceptée le 5 octobre 2026 à 8h32 (version en vigueur)")
  })

  it("tells an older text apart by the start of its hash", () => {
    expect(charterAcceptanceLabel(tReg, { acceptedAt, hash: "3fa9c1e2deadbeef", currentHashes: ["abc"], timeZone: "Europe/Zurich" }))
      .toBe("Convention acceptée le 5 octobre 2026 à 14h32 (version précédente, empreinte 3fa9c1e2)")
  })

  it("crosses midnight with the zone, not the server", () => {
    expect(charterAcceptanceLabel(tReg, { acceptedAt: new Date("2026-10-05T22:30:00Z"), hash: null, currentHashes: ["abc"], timeZone: "Europe/Zurich" }))
      .toBe("Convention acceptée le 6 octobre 2026 à 0h30")
  })
})

describe("add form person (#914)", () => {
  const shiftRef = { id: "s1", roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "10:00", endTime: "12:00", capacity: 3, registrationCount: 1 }
  const regs = [
    { shift: shiftRef, volunteer: { id: "mem-2", firstName: "René", lastName: "Meyer", email: null } },
    { shift: { ...shiftRef, id: "s2" }, volunteer: { id: "mem-3", firstName: "Aline", lastName: "Exemple", email: "Aline@x.org" } },
  ]

  it("matches a chosen member by id, even without email", () => {
    expect(isAddFormPerson(regs[0].volunteer, { volunteerId: "mem-2", email: "" })).toBe(true)
    expect(shiftsOfAddFormPerson(regs, { volunteerId: "mem-2", email: "" })?.map((s) => s.id)).toEqual(["s1"])
  })

  it("matches a typed email, case-insensitively, and nothing when empty", () => {
    expect(shiftsOfAddFormPerson(regs, { volunteerId: "", email: " aline@x.org " })?.map((s) => s.id)).toEqual(["s2"])
    expect(shiftsOfAddFormPerson(regs, { volunteerId: "", email: "" })).toBeUndefined()
  })

  it("prefers the chosen member over a typed email", () => {
    expect(isAddFormPerson(regs[1].volunteer, { volunteerId: "mem-2", email: "aline@x.org" })).toBe(false)
  })

  it("labels a member and announces the search results", () => {
    expect(memberChoiceLabel(tAdd, { id: "m", firstName: "René", lastName: "Meyer", email: null, phone: null, active: false })).toBe("René Meyer (fiche inactive)")
    expect(memberChoiceLabel(tAdd, { id: "m", firstName: "Aline", lastName: "Exemple", email: "a@x.org", phone: null, active: true })).toBe("Aline Exemple, a@x.org")
    expect(memberResultsSentence(tAdd, 0)).toBe("Aucun membre trouvé. Remplissez les champs pour une nouvelle personne.")
    expect(memberResultsSentence(tAdd, 1)).toBe("1 membre trouvé.")
    expect(memberResultsSentence(tAdd, 3)).toBe("3 membres trouvés.")
    expect(memberResultsSentence(tAdd, MEMBER_CHOICES_SHOWN + 4)).toBe(`${MEMBER_CHOICES_SHOWN + 4} membres trouvés, les ${MEMBER_CHOICES_SHOWN} premiers affichés\u00a0: précisez la recherche.`)
  })
})

describe("several shifts in the add form (#918)", () => {
  const a = { id: "s1", roleName: "Bar", label: "Bar", date: "2026-07-04", startTime: "10:00", endTime: "12:00", capacity: 3, registrationCount: 0 }
  const b = { ...a, id: "s2", roleName: "Vestiaire", label: "Vestiaire", startTime: "11:00", endTime: "13:00" }
  const c = { ...a, id: "s3", startTime: "14:00", endTime: "16:00" }

  it("announces one or several shifts", () => {
    expect(manualAddManyAnnouncement(tReg, "Chloé Roy", [a])).toMatch(/^Inscription de Chloé Roy ajoutée : Bar, /)
    expect(manualAddManyAnnouncement(tReg, "Chloé Roy", [a, c])).toMatch(/^Inscriptions de Chloé Roy ajoutées sur 2 créneaux : Bar, .+, de 10h à 12h\u00a0; Bar, .+, de 14h à 16h\.$/)
  })

  it("flags a chosen shift overlapping another chosen one, not itself", () => {
    expect(chosenOverlapMessage(tAdd, b, [a, b])).toBe("Ce créneau chevauche un autre créneau choisi dans ce formulaire.")
    expect(chosenOverlapMessage(tAdd, c, [a, c])).toBeNull()
    expect(chosenOverlapMessage(tAdd, null, [a])).toBeNull()
  })
})
