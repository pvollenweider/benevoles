import { describe, it, expect } from "vitest"
import { availabilityLinkFailure } from "../availability-link-failure"

// #1559: a 500 during a deployment used to tell the volunteer that the link was not valid.
describe("availabilityLinkFailure", () => {
  it("keeps « not found » for the answers that mean it", () => {
    expect(availabilityLinkFailure(404)).toBe("not_found")
    expect(availabilityLinkFailure(400)).toBe("not_found")
    expect(availabilityLinkFailure(410)).toBe("not_found")
  })

  it("says « too many » on a 429", () => {
    expect(availabilityLinkFailure(429)).toBe("too_many")
  })

  it("treats a server error as a page to load again, never as a dead link", () => {
    for (const status of [500, 502, 503, 504]) expect(availabilityLinkFailure(status)).toBe("unavailable")
  })
})
