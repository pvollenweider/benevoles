import { describe, it, expect } from "vitest"
import { outcomeHeading, readOutcome, requestNotice, showsWaitlistNotice } from "../signup-outcome"

const outcome = (query: string) => readOutcome(new URLSearchParams(query))

// What the success page says after a sign-up: never a place where there is only a waiting list.
describe("readOutcome", () => {
  it("reads the waiting-list count of a sign-up that also got places", () => {
    expect(outcome("waitlisted=2")).toMatchObject({ waitlist: false, waitlisted: 2 })
    expect(outcome("")).toMatchObject({ waitlist: false, waitlisted: 0 })
    expect(outcome("waitlisted=abc")).toMatchObject({ waitlisted: 0 })
  })
})

// The sentences themselves: src/i18n/__tests__/signup-success.react.test.tsx.
describe("showsWaitlistNotice", () => {
  it("part of a confirmed sign-up is only a waiting list", () => {
    expect(outcomeHeading(outcome("waitlisted=1"))).toBe("confirmed")
    expect(showsWaitlistNotice(outcome("waitlisted=1"))).toBe(true)
  })

  it("not when no shift is on a waiting list, or when the whole page already is about it", () => {
    expect(showsWaitlistNotice(outcome(""))).toBe(false)
    expect(showsWaitlistNotice(outcome("waitlist=1&waitlisted=2"))).toBe(false)
  })
})

describe("requestNotice", () => {
  it("says whether other shifts are beside the requests, places or a waiting list", () => {
    expect(requestNotice(outcome("requested=1&active=0"))).toBe("all")
    expect(requestNotice(outcome("requested=1&active=1"))).toBe("some")
    expect(requestNotice(outcome("requested=1&active=0&waitlisted=1"))).toBe("some")
    expect(requestNotice(outcome("waitlisted=1"))).toBeNull()
  })
})
