import { describe, it, expect } from "vitest"
import { outcomeHeading, readOutcome, requestNotice, waitlistNotice } from "../signup-outcome"

const outcome = (query: string) => readOutcome(new URLSearchParams(query))

// What the success page says after a sign-up: never a place where there is only a waiting list.
describe("readOutcome", () => {
  it("reads the waiting-list count of a sign-up that also got places", () => {
    expect(outcome("waitlisted=2")).toMatchObject({ waitlist: false, waitlisted: 2 })
    expect(outcome("")).toMatchObject({ waitlist: false, waitlisted: 0 })
    expect(outcome("waitlisted=abc")).toMatchObject({ waitlisted: 0 })
  })
})

describe("waitlistNotice", () => {
  it("says that one of the shifts is only a waiting list, although the sign-up is confirmed", () => {
    const o = outcome("waitlisted=1")
    expect(outcomeHeading(o)).toBe("Inscription confirmée !")
    expect(waitlistNotice(o)).toBe("Un de tes créneaux est complet : pour ce créneau, tu es sur la liste d'attente, ce n'est pas encore une place confirmée. Si une place se libère, tu recevras un email et tu auras 24 heures pour la prendre.")
  })

  it("counts them when there are several", () => {
    expect(waitlistNotice(outcome("waitlisted=3"))).toBe("3 de tes créneaux sont complets : pour ces créneaux, tu es sur la liste d'attente, ce ne sont pas encore des places confirmées. Si une place se libère, tu recevras un email et tu auras 24 heures pour la prendre.")
  })

  it("says nothing when no shift is on a waiting list, or when the whole page already is about it", () => {
    expect(waitlistNotice(outcome(""))).toBeNull()
    expect(waitlistNotice(outcome("waitlist=1&waitlisted=2"))).toBeNull()
  })

  it("leaves the request notice as it was", () => {
    expect(requestNotice(outcome("requested=1&active=1"))).toContain("Un de tes créneaux est sur validation")
    expect(requestNotice(outcome("waitlisted=1"))).toBeNull()
    expect(requestNotice(outcome("requested=1&active=0"))).toContain("Ce créneau est sur validation")
  })

  it("a request beside a waiting-list shift is « un de tes créneaux », not « ce créneau »", () => {
    expect(requestNotice(outcome("requested=1&active=0&waitlisted=1"))).toContain("Un de tes créneaux est sur validation")
  })
})
