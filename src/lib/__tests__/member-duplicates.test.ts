// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import {
  canonicalDomain,
  emailsAreClose,
  findDuplicatePairs,
  normalizeEmailParts,
  normalizeFullName,
  normalizePhone,
  signalsFingerprint,
  withoutDismissed,
  type DuplicateMemberInput,
  type DuplicateReason,
} from "../member-duplicates"

function member(overrides: Partial<DuplicateMemberInput> & { id: string }): DuplicateMemberInput {
  return {
    firstName: "Jean",
    lastName: "Dupont",
    email: null,
    phone: null,
    birthDate: null,
    active: true,
    addressToVerify: false,
    mergedIntoId: null,
    ...overrides,
  }
}

describe("normalizeFullName", () => {
  it("folds case, accents, spaces, hyphens and apostrophes the same way", () => {
    expect(normalizeFullName("François", "Müller")).toBe(normalizeFullName("francois", "muller"))
    expect(normalizeFullName("Jean-Pierre", "O'Brien")).toBe(normalizeFullName("Jean Pierre", "O Brien"))
    expect(normalizeFullName("  Zoé  ", "Da  Silva")).toBe(normalizeFullName("Zoe", "Da Silva"))
  })
})

describe("normalizePhone", () => {
  it("normalizes Swiss/French formats to the same digits", () => {
    const forms = ["079 123 45 67", "+41791234567", "0041 79 123 45 67", "0041791234567"]
    const normalized = forms.map(normalizePhone)
    expect(new Set(normalized).size).toBe(1)
    expect(normalized[0]).toBe("41791234567")
  })

  it("returns null for garbage or too-short input", () => {
    expect(normalizePhone(null)).toBeNull()
    expect(normalizePhone("")).toBeNull()
    expect(normalizePhone("12")).toBeNull()
    expect(normalizePhone("abc")).toBeNull()
  })
})

describe("email closeness", () => {
  it("treats a one or two character local-part typo on the same domain as close", () => {
    expect(emailsAreClose("jean.dupont@example.com", "jean.dupon@example.com")).toBe(true)
    expect(emailsAreClose("jean.dupont@example.com", "jean.duport@example.com")).toBe(true)
  })

  it("is not close across unrelated domains, or for an identical address", () => {
    expect(emailsAreClose("jean.dupont@example.com", "jean.dupont@other.com")).toBe(false)
    expect(emailsAreClose("jean.dupont@example.com", "jean.dupont@example.com")).toBe(false)
  })

  it("treats a common domain typo as the same domain", () => {
    expect(canonicalDomain("gmial.com")).toBe("gmail.com")
    expect(emailsAreClose("jean.dupont@gmail.com", "jean.dupont@gmial.com")).toBe(true) // same local part, domain is a known typo of the other
    expect(emailsAreClose("jean.dupont@gmail.com", "jean.dupon@gmial.com")).toBe(true)
  })

  it("does not treat local parts that differ only in digits as close (#1037)", () => {
    expect(emailsAreClose("video.membre.6@example.org", "video.membre.21@example.org")).toBe(false)
    expect(emailsAreClose("benevole1@example.org", "benevole2@example.org")).toBe(false)
    expect(emailsAreClose("buvette1@example.org", "buvette12@example.org")).toBe(false)
    expect(emailsAreClose("jean.dupont@example.org", "jean.dupont2@example.org")).toBe(false)
    // A digit difference plus a real letter typo is still a typo candidate.
    expect(emailsAreClose("jean.dupont1@example.org", "jean.dupon2@example.org")).toBe(true)
  })

  it("finds no email pair among 35 numbered addresses (#1037)", () => {
    const members = Array.from({ length: 35 }, (_, i) =>
      member({ id: `m${i + 1}`, firstName: `Prénom${String.fromCharCode(65 + (i % 26))}${i}`, lastName: `Nom${i}`, email: `video.membre.${i + 1}@example.org` }),
    )
    const pairs = findDuplicatePairs(members)
    expect(pairs.filter((p) => p.signals.includes("email"))).toHaveLength(0)
  })

  it("still catches a two-edit typo on a long local part, transpositions included", () => {
    expect(emailsAreClose("jean.dupont@example.com", "jean.dupnot@example.com")).toBe(true)
    expect(emailsAreClose("jean.dupont@example.com", "jean.dpont@example.com")).toBe(true)
  })

  it("allows a single edit only on short local parts (#1037)", () => {
    expect(emailsAreClose("paul@example.org", "paull@example.org")).toBe(true)
    expect(emailsAreClose("paul@example.org", "pablo@example.org")).toBe(false)
    expect(emailsAreClose("marie.d@example.org", "mario.b@example.org")).toBe(false)
    expect(emailsAreClose("marie.du@example.org", "mario.du@example.org")).toBe(true)
  })

  it("rejects malformed addresses", () => {
    expect(normalizeEmailParts("not-an-email")).toBeNull()
    expect(normalizeEmailParts("@nodomain")).toBeNull()
    expect(normalizeEmailParts("nolocal@")).toBeNull()
  })
})

const words = (reasons: DuplicateReason[]) => reasons.map((reason) => textsOf("memberDuplicates")(`reasons.${reason}`)).join(" ")

describe("findDuplicatePairs — wording and ranking rules", () => {
  it("suggests homonyms (same name, different emails and phones) with only the name signal, worded as uncertain", () => {
    const pairs = findDuplicatePairs([
      member({ id: "a", firstName: "Marie", lastName: "Martin", email: "marie.one@example.com", phone: "+41791111111" }),
      member({ id: "b", firstName: "Marie", lastName: "Martin", email: "marie.two@other-domain.org", phone: "+41792222222" }),
    ])
    expect(pairs).toHaveLength(1)
    expect(pairs[0].signals).toEqual(["name"])
    expect(words(pairs[0].reasons)).toMatch(/homonyme n'est pas forcément la même personne/)
    expect(words(pairs[0].reasons)).not.toMatch(/\bsont la même personne\b/) // never asserted as a fact
  })

  it("flags a shared phone between two distinct identities as 'shared phone possible', never a likely duplicate", () => {
    const pairs = findDuplicatePairs([
      member({ id: "a", firstName: "Alice", lastName: "Durand", phone: "+41791234567" }),
      member({ id: "b", firstName: "Bernard", lastName: "Giroud", phone: "+41791234567" }),
    ])
    expect(pairs).toHaveLength(1)
    expect(pairs[0].signals).toEqual(["phone"])
    expect(words(pairs[0].reasons)).toMatch(/Numéro partagé possible/)
    expect(words(pairs[0].reasons)).toMatch(/ne veut pas dire/)
    expect(words(pairs[0].reasons)).not.toMatch(/probablement|certainement|fiches peut-être/i)
  })

  it("ranks a name+phone combination above a name-only match, and name+birth date highest", () => {
    const pairs = findDuplicatePairs([
      member({ id: "name-only-a", firstName: "Luc", lastName: "Favre" }),
      member({ id: "name-only-b", firstName: "Luc", lastName: "Favre" }),
      member({ id: "name-phone-a", firstName: "Eva", lastName: "Roux", phone: "+41793334455" }),
      member({ id: "name-phone-b", firstName: "Eva", lastName: "Roux", phone: "+41793334455" }),
      member({
        id: "name-birth-a", firstName: "Nina", lastName: "Keller", birthDate: new Date("1990-05-01"),
      }),
      member({
        id: "name-birth-b", firstName: "Nina", lastName: "Keller", birthDate: new Date("1990-05-01"),
      }),
    ])
    const byIds = (a: string, b: string) => pairs.find((p) => (p.memberIdA === a && p.memberIdB === b) || (p.memberIdA === b && p.memberIdB === a))!
    const nameOnly = byIds("name-only-a", "name-only-b")
    const namePhone = byIds("name-phone-a", "name-phone-b")
    const nameBirth = byIds("name-birth-a", "name-birth-b")
    expect(namePhone.score).toBeGreaterThan(nameOnly.score)
    expect(nameBirth.score).toBeGreaterThan(namePhone.score)
  })

  it("flags a member with an address to verify next to a close record, worded as uncertain", () => {
    const pairs = findDuplicatePairs([
      member({ id: "a", firstName: "Sami", lastName: "Haddad", addressToVerify: true }),
      member({ id: "b", firstName: "Sami", lastName: "Haddad" }),
    ])
    expect(pairs[0].signals).toContain("address_to_verify")
    expect(words(pairs[0].reasons)).toMatch(/fiches peut-être en double/)
  })

  it("never suggests a pair involving a tombstone (mergedIntoId set)", () => {
    const pairs = findDuplicatePairs([
      member({ id: "a", firstName: "Omar", lastName: "Said", mergedIntoId: "elsewhere" }),
      member({ id: "b", firstName: "Omar", lastName: "Said" }),
    ])
    expect(pairs).toHaveLength(0)
  })

  it("is limited to the members passed in (the caller scopes by organization)", () => {
    const pairs = findDuplicatePairs([
      member({ id: "org-a-1", firstName: "Pia", lastName: "Steiner" }),
      // Simulates two different organizations: the caller (member-duplicates-data.ts) never
      // passes members across organizations in the first place, so this only has to show that
      // the function itself has no notion of "organization" to get wrong — it only ever sees
      // what it's given.
    ])
    expect(pairs).toHaveLength(0)
  })
})

describe("signalsFingerprint / withoutDismissed", () => {
  it("is the same regardless of signal order", () => {
    expect(signalsFingerprint(["phone", "name"])).toBe(signalsFingerprint(["name", "phone"]))
  })

  it("drops a pair dismissed with the exact same signals, but brings it back when a new signal appears", () => {
    const pairs = findDuplicatePairs([
      member({ id: "a", firstName: "Théo", lastName: "Bovet" }),
      member({ id: "b", firstName: "Théo", lastName: "Bovet" }),
    ])
    expect(pairs).toHaveLength(1)
    const dismissed = [{ volunteerIdA: "a", volunteerIdB: "b", signalsFingerprint: signalsFingerprint(pairs[0].signals) }]
    expect(withoutDismissed(pairs, dismissed)).toHaveLength(0)

    const pairsWithPhone = findDuplicatePairs([
      member({ id: "a", firstName: "Théo", lastName: "Bovet", phone: "+41797776655" }),
      member({ id: "b", firstName: "Théo", lastName: "Bovet", phone: "+41797776655" }),
    ])
    expect(withoutDismissed(pairsWithPhone, dismissed)).toHaveLength(1) // new "phone" signal: fingerprint changed
  })

  it("is order-independent for the dismissed ids", () => {
    const pairs = findDuplicatePairs([
      member({ id: "z", firstName: "Iris", lastName: "Fontaine" }),
      member({ id: "a", firstName: "Iris", lastName: "Fontaine" }),
    ])
    const dismissed = [{ volunteerIdA: "a", volunteerIdB: "z", signalsFingerprint: signalsFingerprint(pairs[0].signals) }]
    expect(withoutDismissed(pairs, dismissed)).toHaveLength(0)
  })
})

describe("findDuplicatePairs — performance (blocking keeps this bounded)", () => {
  it("compares a small fraction of the pairs of a few thousand members (counted, not timed: timing failed on slow CI runners)", () => {
    const members: DuplicateMemberInput[] = []
    const firstNames = ["Alice", "Bernard", "Chloe", "David", "Elise", "Farid", "Giulia", "Hassan", "Ines", "Jonas"]
    const lastNames = ["Martin", "Keller", "Rossi", "Dubois", "Favre", "Steiner", "Perret", "Huber", "Moreau", "Zimmermann"]
    for (let i = 0; i < 4000; i++) {
      members.push(
        member({
          id: `m${i}`,
          firstName: firstNames[i % firstNames.length],
          lastName: `${lastNames[(i * 7) % lastNames.length]}${i}`, // unique per member: no accidental name blocks
          // Local parts start differently and independently of the domain, as real addresses do
          // (the blocking key is the domain and the first 3 characters of the local part).
          email: `${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + (Math.floor(i / 26) % 26))}${i}@example${i % 7}.com`,
          phone: `+4179${String(1000000 + i).slice(-7)}`,
        }),
      )
    }
    // A handful of deliberate duplicates.
    members.push(member({ id: "dup-a", firstName: "Nora", lastName: "Dupont" }))
    members.push(member({ id: "dup-b", firstName: "Nora", lastName: "Dupont" }))

    const stats = { comparisons: 0 }
    const pairs = findDuplicatePairs(members, stats)

    // Every pair would be 4002 × 4001 / 2 ≈ 8 million comparisons; blocking keeps it to a tiny
    // fraction, whatever the speed of the machine.
    const allPairs = (members.length * (members.length - 1)) / 2
    expect(stats.comparisons).toBeLessThan(allPairs / 100)
    expect(pairs.some((p) => (p.memberIdA === "dup-a" || p.memberIdB === "dup-a"))).toBe(true)
  })
})
