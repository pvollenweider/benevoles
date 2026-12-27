// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import {
  buildMergePlan,
  buildMergePreview,
  fieldDiffs,
  mergeConflicts,
  refuseMerge,
  registrationRank,
  resolvedFields,
  UnresolvedConflictsError,
  type MemberMergeInput,
  type VolunteerLite,
} from "../member-merge"

function volunteer(overrides: Partial<VolunteerLite> & { id: string }): VolunteerLite {
  return {
    firstName: "Alice",
    lastName: "Martin",
    email: "alice@example.com",
    phone: null,
    tags: [],
    notes: null,
    birthDate: null,
    availabilityPeriods: [],
    availabilityNote: null,
    active: true,
    createdAt: new Date("2026-01-01"),
    organizationId: "org-1",
    mergedIntoId: null,
    ...overrides,
  }
}

function baseInput(overrides: Partial<MemberMergeInput> = {}): MemberMergeInput {
  return {
    keep: volunteer({ id: "keep-1" }),
    absorb: volunteer({ id: "absorb-1", email: "alice.wrong@example.com" }),
    shifts: [],
    keepRegistrations: [],
    absorbRegistrations: [],
    keepInvites: [],
    absorbInvites: [],
    keepShiftDeclines: [],
    absorbShiftDeclines: [],
    keepAnswers: [],
    absorbAnswers: [],
    absorbPushSubscriptions: [],
    absorbDeliveryOutcomes: [],
    sectorLeadersMatchingAbsorbed: [],
    keepAddressHash: "hash-keep",
    ...overrides,
  }
}

describe("refuseMerge", () => {
  it("refuses merging a record with itself", () => {
    const keep = volunteer({ id: "a" })
    expect(refuseMerge({ keep, absorb: keep })).toMatch(/elle-même/)
  })

  it("refuses merging across organizations", () => {
    const keep = volunteer({ id: "a", organizationId: "org-1" })
    const absorb = volunteer({ id: "b", organizationId: "org-2" })
    expect(refuseMerge({ keep, absorb })).toBe("Non trouvé")
  })

  it("refuses when either side was already merged", () => {
    const keep = volunteer({ id: "a" })
    const absorb = volunteer({ id: "b", mergedIntoId: "c" })
    expect(refuseMerge({ keep, absorb })).toMatch(/déjà été fusionnée/)
  })

  it("allows an inactive absorbed record", () => {
    const keep = volunteer({ id: "a" })
    const absorb = volunteer({ id: "b", active: false })
    expect(refuseMerge({ keep, absorb })).toBeNull()
  })
})

describe("fieldDiffs / resolvedFields", () => {
  it("reports differing fields and defaults to keeping the kept value", () => {
    const input = baseInput()
    const diffs = fieldDiffs(input, {})
    const email = diffs.find((d) => d.field === "email")!
    expect(email.differs).toBe(true)
    expect(email.chosen).toBe("keep")
    expect(resolvedFields(input, {}).email).toBe("alice@example.com")
  })

  it("applies an explicit choice to take the absorbed value", () => {
    const input = baseInput()
    expect(resolvedFields(input, { fields: { email: "absorb" } }).email).toBe("alice.wrong@example.com")
  })

  it("unions tags and availability periods without a choice", () => {
    const input = baseInput({
      keep: volunteer({ id: "keep-1", tags: ["benevole"], availabilityPeriods: ["morning"] }),
      absorb: volunteer({ id: "absorb-1", tags: ["cuisine"], availabilityPeriods: ["evening"] }),
    })
    const resolved = resolvedFields(input, {})
    expect(resolved.tags.sort()).toEqual(["benevole", "cuisine"])
    expect(resolved.availabilityPeriods.sort()).toEqual(["evening", "morning"])
  })

  it("concatenates notes on request", () => {
    const input = baseInput({
      keep: volunteer({ id: "keep-1", notes: "Allergie noix" }),
      absorb: volunteer({ id: "absorb-1", notes: "Dispo le soir" }),
    })
    expect(resolvedFields(input, { notesMode: "concatenate" }).notes).toBe("Allergie noix\n\nDispo le soir")
  })
})

describe("mergeConflicts — same shift", () => {
  const shift = { id: "s1", eventId: "e1", roleName: "Bar", label: "Bar samedi", date: new Date("2030-06-01"), startTime: "10:00", endTime: "12:00", minAge: null, maxPerVolunteer: null, reservedTags: [] }

  it("flags both records live on the same shift, resolved by rank when not tied", () => {
    const input = baseInput({
      shifts: [shift],
      keepRegistrations: [{ id: "r-keep", eventId: "e1", shiftId: "s1", status: "waiting", checkedInAt: null }],
      absorbRegistrations: [{ id: "r-absorb", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
    })
    const conflicts = mergeConflicts(input, {})
    const c = conflicts.find((c) => c.kind === "same_shift")
    expect(c).toMatchObject({ kind: "same_shift", shiftId: "s1", resolvedBy: "rank" })
  })

  it("the plan cancels the losing registration and reassigns the other", () => {
    const input = baseInput({
      shifts: [shift],
      keepRegistrations: [{ id: "r-keep", eventId: "e1", shiftId: "s1", status: "waiting", checkedInAt: null }],
      absorbRegistrations: [{ id: "r-absorb", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
    })
    const plan = buildMergePlan(input, {})
    expect(plan.registrationsToCancel).toEqual([{ id: "r-keep", shiftLabel: "Bar samedi", keptId: "r-absorb" }])
    expect(plan.registrationsToReassign).toEqual(["r-absorb"])
  })

  it("attendance (checkedInAt) wins over status rank", () => {
    const input = baseInput({
      shifts: [shift],
      keepRegistrations: [{ id: "r-keep", eventId: "e1", shiftId: "s1", status: "waiting", checkedInAt: new Date() }],
      absorbRegistrations: [{ id: "r-absorb", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
    })
    const plan = buildMergePlan(input, {})
    expect(plan.registrationsToCancel.map((r) => r.id)).toEqual(["r-absorb"])
  })

  // The « absent » state (#1141): what an organizer recorded on site is kept.
  it("a present registration wins over an absent one, whichever record holds it", () => {
    const present = { id: "r-present", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: new Date("2030-06-01T08:05:00Z"), attendanceStatus: null }
    const absent = { id: "r-absent", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null, attendanceStatus: "absent" }
    const keepPresent = baseInput({ shifts: [shift], keepRegistrations: [present], absorbRegistrations: [absent] })
    expect(buildMergePlan(keepPresent, {}).registrationsToCancel.map((r) => r.id)).toEqual(["r-absent"])
    // The cancelled loser still moves to the kept record, as every row of the absorbed one does.
    expect(buildMergePlan(keepPresent, {}).registrationsToReassign).toEqual(["r-absent"])
    const absorbPresent = baseInput({ shifts: [shift], keepRegistrations: [absent], absorbRegistrations: [present] })
    expect(buildMergePlan(absorbPresent, {}).registrationsToCancel.map((r) => r.id)).toEqual(["r-absent"])
    expect(buildMergePlan(absorbPresent, {}).registrationsToReassign).toEqual(["r-present"])
    expect(mergeConflicts(absorbPresent, {}).find((c) => c.kind === "same_shift")).toMatchObject({ resolvedBy: "rank" })
  })

  it("an absent registration wins over an expected one, whichever record holds it", () => {
    const absent = { id: "r-absent", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null, attendanceStatus: "absent" }
    const expected = { id: "r-expected", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null, attendanceStatus: null }
    const keepExpected = baseInput({ shifts: [shift], keepRegistrations: [expected], absorbRegistrations: [absent] })
    expect(buildMergePlan(keepExpected, {}).registrationsToCancel.map((r) => r.id)).toEqual(["r-expected"])
    expect(buildMergePlan(keepExpected, {}).registrationsToReassign).toEqual(["r-absent"])
    expect(mergeConflicts(keepExpected, {}).find((c) => c.kind === "same_shift")).toMatchObject({ resolvedBy: "rank" })
    const keepAbsent = baseInput({ shifts: [shift], keepRegistrations: [absent], absorbRegistrations: [expected] })
    expect(buildMergePlan(keepAbsent, {}).registrationsToCancel.map((r) => r.id)).toEqual(["r-expected"])
  })

  it("the rank orders present over absent over expected, and a row read without the column is expected or present", () => {
    const reg = (over: object) => ({ id: "r", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null, ...over })
    const present = registrationRank(reg({ checkedInAt: new Date() }))
    const absent = registrationRank(reg({ attendanceStatus: "absent" }))
    const expected = registrationRank(reg({ attendanceStatus: null }))
    expect(present).toBeGreaterThan(absent)
    expect(absent).toBeGreaterThan(expected)
    expect(registrationRank(reg({}))).toBe(expected)
    // A recorded absence beats any status without one, as a check-in does.
    expect(absent).toBeGreaterThan(registrationRank(reg({ status: "active" })))
    expect(registrationRank(reg({ status: "waiting", attendanceStatus: "absent" }))).toBeGreaterThan(expected)
  })

  it("the rank orders present over left_early over absent over expected (#1141)", () => {
    const reg = (over: object) => ({ id: "r", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null, ...over })
    const present = registrationRank(reg({ checkedInAt: new Date() }))
    const leftEarly = registrationRank(reg({ checkedInAt: new Date(), attendanceStatus: "left_early" }))
    const absent = registrationRank(reg({ attendanceStatus: "absent" }))
    const expected = registrationRank(reg({ attendanceStatus: null }))
    expect(present).toBeGreaterThan(leftEarly)
    expect(leftEarly).toBeGreaterThan(absent)
    expect(absent).toBeGreaterThan(expected)
    // A left-early row keeps its arrival, which the rank reads before the status.
    expect(leftEarly).toBeLessThan(present)
  })

  it("a row with both a check-in and « absent » (rolling deployment) ranks as present", () => {
    const reg = (over: object) => ({ id: "r", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null, ...over })
    const mixed = registrationRank(reg({ checkedInAt: new Date(), attendanceStatus: "absent" }))
    expect(mixed).toBe(registrationRank(reg({ checkedInAt: new Date() })))
    expect(mixed).toBeGreaterThan(registrationRank(reg({ attendanceStatus: "absent" })))
  })

  it("the winner keeps its own row: the plan moves or cancels registrations, it never rewrites attendance columns", () => {
    const input = baseInput({
      shifts: [shift],
      keepRegistrations: [{ id: "r-expected", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null, attendanceStatus: null }],
      absorbRegistrations: [{ id: "r-absent", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null, attendanceStatus: "absent" }],
    })
    const plan = buildMergePlan(input, {})
    expect(JSON.stringify(plan)).not.toMatch(/attendance|checkedInAt/)
  })

  it("respects an explicit choice over the rank default", () => {
    const input = baseInput({
      shifts: [shift],
      keepRegistrations: [{ id: "r-keep", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
      absorbRegistrations: [{ id: "r-absorb", eventId: "e1", shiftId: "s1", status: "waiting", checkedInAt: null }],
    })
    const plan = buildMergePlan(input, { registrationConflicts: { s1: "absorb" } })
    expect(plan.registrationsToCancel.map((r) => r.id)).toEqual(["r-keep"])
  })
})

describe("mergeConflicts — overlap, role limit, min age, reserved role", () => {
  it("reports an overlap between a kept and an absorbed shift, non-blocking", () => {
    const shiftA = { id: "sa", eventId: "e1", roleName: "Bar", label: "A", date: new Date("2030-06-01"), startTime: "10:00", endTime: "14:00", minAge: null, maxPerVolunteer: null, reservedTags: [] }
    const shiftB = { id: "sb", eventId: "e1", roleName: "Accueil", label: "B", date: new Date("2030-06-01"), startTime: "12:00", endTime: "16:00", minAge: null, maxPerVolunteer: null, reservedTags: [] }
    const input = baseInput({
      shifts: [shiftA, shiftB],
      keepRegistrations: [{ id: "r1", eventId: "e1", shiftId: "sa", status: "active", checkedInAt: null }],
      absorbRegistrations: [{ id: "r2", eventId: "e1", shiftId: "sb", status: "active", checkedInAt: null }],
    })
    const conflicts = mergeConflicts(input, {})
    expect(conflicts).toContainEqual({ kind: "overlap", shiftIds: ["sa", "sb"], labels: ["A", "B"] })
    expect(buildMergePlan(input, {})).toBeTruthy() // non-blocking: plan still builds
  })

  it("reports a role limit exceeded across the merged registrations", () => {
    const shifts = [
      { id: "s1", eventId: "e1", roleName: "Bar", label: "Bar 1", date: new Date("2030-06-01"), startTime: "10:00", endTime: "12:00", minAge: null, maxPerVolunteer: 1, reservedTags: [] },
      { id: "s2", eventId: "e1", roleName: "Bar", label: "Bar 2", date: new Date("2030-06-02"), startTime: "10:00", endTime: "12:00", minAge: null, maxPerVolunteer: 1, reservedTags: [] },
    ]
    const input = baseInput({
      shifts,
      keepRegistrations: [{ id: "r1", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
      absorbRegistrations: [{ id: "r2", eventId: "e1", shiftId: "s2", status: "active", checkedInAt: null }],
    })
    expect(mergeConflicts(input, {})).toContainEqual({ kind: "role_limit", roleName: "Bar", limit: 1, count: 2 })
  })

  it("reports a minimum age conflict against the resolved birth date", () => {
    const shift = { id: "s1", eventId: "e1", roleName: "Bar", label: "Bar", date: new Date("2030-06-01"), startTime: "10:00", endTime: "12:00", minAge: 18, maxPerVolunteer: null, reservedTags: [] }
    const input = baseInput({
      shifts: [shift],
      keep: volunteer({ id: "keep-1", birthDate: new Date("2015-01-01") }),
      absorbRegistrations: [{ id: "r2", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
    })
    expect(mergeConflicts(input, {})).toContainEqual(expect.objectContaining({ kind: "min_age", shiftId: "s1" }))
  })

  it("reports a reserved-role conflict when the merged tags don't match", () => {
    const shift = { id: "s1", eventId: "e1", roleName: "Securite", label: "Sécurité", date: new Date("2030-06-01"), startTime: "10:00", endTime: "12:00", minAge: null, maxPerVolunteer: null, reservedTags: ["certifie"] }
    const input = baseInput({
      shifts: [shift],
      absorbRegistrations: [{ id: "r2", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
    })
    expect(mergeConflicts(input, {})).toContainEqual(expect.objectContaining({ kind: "reserved_role", shiftId: "s1" }))
  })

  it("reports a reserved-answer conflict when the merged record lacks an accepted answer (#962)", () => {
    const shift = { id: "s1", eventId: "e1", roleName: "Navette", label: "Navette", date: new Date("2030-06-01"), startTime: "10:00", endTime: "12:00", minAge: null, maxPerVolunteer: null, reservedTags: [], reservedQuestionId: "q1", reservedAnswers: ["Oui"] }
    const input = baseInput({
      shifts: [shift],
      absorbRegistrations: [{ id: "r2", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
    })
    expect(mergeConflicts(input, {})).toContainEqual(expect.objectContaining({ kind: "reserved_answer", shiftId: "s1" }))
    expect(mergeConflicts(baseInput({ ...input, keepAnswers: [{ id: "a1", questionId: "q1", eventId: "e1", values: ["Oui"] }] }), {})).not.toContainEqual(expect.objectContaining({ kind: "reserved_answer" }))
  })
})

describe("mergeConflicts — answers and invites", () => {
  it("blocks on an incompatible answer until the organizer picks one", () => {
    const input = baseInput({
      keepAnswers: [{ id: "a-keep", questionId: "q1", eventId: "e1", values: ["oui"] }],
      absorbAnswers: [{ id: "a-absorb", questionId: "q1", eventId: "e1", values: ["non"] }],
    })
    expect(() => buildMergePlan(input, {})).toThrow(UnresolvedConflictsError)
    const plan = buildMergePlan(input, { answerConflicts: { q1: "absorb" } })
    expect(plan.answerIdsToDrop).toEqual(["a-keep"])
    expect(plan.answerIdsToReassign).toEqual(["a-absorb"])
  })

  it("does not conflict when both answered the same thing", () => {
    const input = baseInput({
      keepAnswers: [{ id: "a-keep", questionId: "q1", eventId: "e1", values: ["oui"] }],
      absorbAnswers: [{ id: "a-absorb", questionId: "q1", eventId: "e1", values: ["oui"] }],
    })
    expect(mergeConflicts(input, {}).some((c) => c.kind === "same_question")).toBe(false)
  })

  it("resolves a same-event invite automatically when only one was used", () => {
    const input = baseInput({
      keepInvites: [{ id: "i-keep", eventId: "e1", usedAt: null }],
      absorbInvites: [{ id: "i-absorb", eventId: "e1", usedAt: new Date() }],
    })
    expect(mergeConflicts(input, {}).find((c) => c.kind === "same_event_invite")).toMatchObject({ blocking: false, resolvedBy: "used_first" })
    const plan = buildMergePlan(input, {})
    expect(plan.inviteIdsToReassign).toEqual(["i-absorb"])
    expect(plan.inviteIdsToDelete).toEqual(["i-keep"])
  })

  it("blocks a same-event invite when neither or both were used, until chosen", () => {
    const input = baseInput({
      keepInvites: [{ id: "i-keep", eventId: "e1", usedAt: null }],
      absorbInvites: [{ id: "i-absorb", eventId: "e1", usedAt: null }],
    })
    expect(() => buildMergePlan(input, {})).toThrow(UnresolvedConflictsError)
    const plan = buildMergePlan(input, { inviteConflicts: { e1: "absorb" } })
    expect(plan.inviteIdsToReassign).toEqual(["i-absorb"])
  })
})

describe("buildMergePreview", () => {
  it("counts registrations by status, dropped push subscriptions and delivery outcomes by address hash", () => {
    const input = baseInput({
      absorbRegistrations: [
        { id: "r1", eventId: "e1", shiftId: "s1", status: "cancelled", checkedInAt: null },
        { id: "r2", eventId: "e1", shiftId: "s2", status: "active", checkedInAt: null },
      ],
      absorbPushSubscriptions: [{ id: "p1", endpoint: "https://x" }],
      absorbDeliveryOutcomes: [
        { id: "d1", addressHash: "hash-keep" },
        { id: "d2", addressHash: "hash-other" },
      ],
    })
    const preview = buildMergePreview(input, {})
    expect(preview.counts.registrationsByStatus).toEqual({ cancelled: 1, active: 1 })
    expect(preview.counts.pushSubscriptionsDropped).toBe(1)
    expect(preview.counts.deliveryOutcomesReassigned).toBe(1)
    expect(preview.counts.deliveryOutcomesLeft).toBe(1)
  })
})

describe("buildMergePlan — delivery outcomes and push subscriptions", () => {
  it("only reassigns delivery outcomes matching the kept address hash, drops push subscriptions", () => {
    const input = baseInput({
      absorbPushSubscriptions: [{ id: "p1", endpoint: "https://x" }],
      absorbDeliveryOutcomes: [
        { id: "d1", addressHash: "hash-keep" },
        { id: "d2", addressHash: "hash-other" },
        { id: "d3", addressHash: null },
      ],
    })
    const plan = buildMergePlan(input, {})
    expect(plan.deliveryOutcomeIdsToReassign).toEqual(["d1"])
    expect(plan.pushSubscriptionIdsToDelete).toEqual(["p1"])
  })

  it("lists every moved registration and invite for token regeneration", () => {
    const input = baseInput({
      absorbRegistrations: [{ id: "r1", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
      absorbInvites: [{ id: "i1", eventId: "e2", usedAt: null }],
    })
    const plan = buildMergePlan(input, {})
    expect(plan.tokenRegeneration).toEqual({ registrationIds: ["r1"], inviteIds: ["i1"] })
  })
})

describe("buildMergePlan — « Je ne peux pas » answers (#1303)", () => {
  it("unites both records' answers and drops one where a live registration holds the shift", () => {
    const input = baseInput({
      keepRegistrations: [{ id: "r-keep", eventId: "e1", shiftId: "s1", status: "active", checkedInAt: null }],
      absorbRegistrations: [{ id: "r-absorb", eventId: "e1", shiftId: "s2", status: "waiting", checkedInAt: null }],
      keepShiftDeclines: [
        { id: "d-keep-s3", shiftId: "s3", declinedAt: new Date("2026-06-20T10:00:00Z") },
        { id: "d-keep-s1", shiftId: "s1", declinedAt: new Date("2026-06-20T10:00:00Z") },
      ],
      absorbShiftDeclines: [
        { id: "d-absorb-s3", shiftId: "s3", declinedAt: new Date("2026-06-21T10:00:00Z") },
        { id: "d-absorb-s2", shiftId: "s2", declinedAt: new Date("2026-06-21T10:00:00Z") },
        { id: "d-absorb-s4", shiftId: "s4", declinedAt: new Date("2026-06-21T10:00:00Z") },
      ],
    })
    const plan = buildMergePlan(input, {})
    // The kept record's answer on s3 wins over the duplicate; s1 and s2 are held live.
    expect(plan.shiftDeclineIdsToReassign).toEqual(["d-absorb-s4"])
    expect(plan.shiftDeclineIdsToDrop).toEqual(["d-keep-s1", "d-absorb-s3", "d-absorb-s2"])
    expect(buildMergePreview(input, {}).counts).toMatchObject({ shiftDeclinesReassigned: 1, shiftDeclinesDropped: 3 })
  })
})
