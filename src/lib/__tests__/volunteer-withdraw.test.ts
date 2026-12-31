import { describe, it, expect } from "vitest"
import {
  WITHDRAWABLE_STATUSES, WITHDRAWAL_MESSAGE_MAX, planVolunteerWithdraw,
} from "../volunteer-withdraw"
import { withdrawalConfirmation, withdrawalMoment } from "../withdrawal-answer"
import { withdrawRequestSchema } from "../volunteer-withdraw-schema"

describe("planVolunteerWithdraw", () => {
  it("lets every live status be withdrawn", () => {
    expect([...WITHDRAWABLE_STATUSES]).toEqual(["active", "waiting", "offered", "requested"])
    for (const s of WITHDRAWABLE_STATUSES) expect(planVolunteerWithdraw(s)).not.toBeNull()
  })

  it("releases a spot for a place, a request and an offered spot", () => {
    expect(planVolunteerWithdraw("active")).toEqual({ releasesSpot: true, notifiesOrganizers: true })
    expect(planVolunteerWithdraw("requested")).toEqual({ releasesSpot: true, notifiesOrganizers: true })
    expect(planVolunteerWithdraw("offered")).toEqual({ releasesSpot: true, notifiesOrganizers: false })
  })

  it("releases nothing when leaving the waitlist", () => {
    expect(planVolunteerWithdraw("waiting")).toEqual({ releasesSpot: false, notifiesOrganizers: false })
  })

  it("notifies organizers only for a confirmed place or a pending request (#559)", () => {
    expect(planVolunteerWithdraw("active")!.notifiesOrganizers).toBe(true)
    expect(planVolunteerWithdraw("requested")!.notifiesOrganizers).toBe(true)
    expect(planVolunteerWithdraw("waiting")!.notifiesOrganizers).toBe(false)
    expect(planVolunteerWithdraw("offered")!.notifiesOrganizers).toBe(false)
  })

  it("refuses statuses that are no longer live", () => {
    for (const s of ["cancelled", "refused", "expired", ""]) expect(planVolunteerWithdraw(s)).toBeNull()
  })
})

describe("withdrawRequestSchema", () => {
  it("accepts no message, an empty one, or one within the limit, trimmed", () => {
    expect(withdrawRequestSchema.safeParse({}).success).toBe(true)
    expect(withdrawRequestSchema.safeParse({ message: "" }).success).toBe(true)
    const parsed = withdrawRequestSchema.safeParse({ message: "  Paul peut me remplacer  " })
    expect(parsed.success).toBe(true)
    if (parsed.success) expect(parsed.data.message).toBe("Paul peut me remplacer")
  })

  it(`refuses a message over ${WITHDRAWAL_MESSAGE_MAX} characters`, () => {
    expect(withdrawRequestSchema.safeParse({ message: "a".repeat(WITHDRAWAL_MESSAGE_MAX) }).success).toBe(true)
    expect(withdrawRequestSchema.safeParse({ message: "a".repeat(WITHDRAWAL_MESSAGE_MAX + 1) }).success).toBe(false)
  })
})

describe("withdrawal confirmation sent to the volunteer (#809)", () => {
  it("says what was done, by previous status", () => {
    expect(withdrawalConfirmation("active")).toBe("Ton inscription a été annulée")
    expect(withdrawalConfirmation("requested")).toBe("Ta demande d'inscription a été retirée")
    expect(withdrawalConfirmation("waiting")).toBe("Tu as quitté la liste d'attente")
    expect(withdrawalConfirmation("offered")).toBe("Tu as refusé la place qui t'était proposée")
  })

  it("dates the change in the organisation's time zone", () => {
    const at = new Date("2026-10-09T22:30:00Z")
    expect(withdrawalMoment(at, "Europe/Zurich")).toBe("le 10 octobre à 00:30")
    expect(withdrawalMoment(at, "UTC")).toBe("le 9 octobre à 22:30")
  })
})
