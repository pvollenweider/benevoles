import { describe, it, expect } from "vitest"
import { memoryStore } from "../rate-limit"
import { MISS_ROUTES, recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed, TOKEN_MISS_LIMIT, TOKEN_USE_LIMITS } from "../token-rate-limit"
import { FAIL_CLOSED_ROUTES } from "../rate-limit"

const req = (ip: string) => new Request("http://localhost/api/public/registrations/x", { headers: { "x-forwarded-for": ip } })

describe("personal-link rate limits (#609)", () => {
  it("blocks an IP only after its failed lookups are used up", async () => {
    const store = memoryStore()
    for (let i = 0; i < TOKEN_MISS_LIMIT; i++) {
      expect(await tokenLookupsBlocked(req("1.1.1.1"), store)).toBe(false)
      await recordTokenMiss(req("1.1.1.1"), store)
    }
    expect(await tokenLookupsBlocked(req("1.1.1.1"), store)).toBe(true)
  })

  it("an IP's misses do not block another IP", async () => {
    const store = memoryStore()
    for (let i = 0; i < TOKEN_MISS_LIMIT; i++) await recordTokenMiss(req("1.1.1.1"), store)
    expect(await tokenLookupsBlocked(req("2.2.2.2"), store)).toBe(false)
  })

  it("counts calendar-subscription misses apart from personal-link misses (#961), with the same limit", async () => {
    const store = memoryStore()
    for (let i = 0; i < TOKEN_MISS_LIMIT; i++) await recordTokenMiss(req("3.3.3.3"), store, "calendar")
    expect(await tokenLookupsBlocked(req("3.3.3.3"), store, "calendar")).toBe(true)
    // Stale subscriptions polled from a shared address never lock anyone out of their personal page.
    expect(await tokenLookupsBlocked(req("3.3.3.3"), store)).toBe(false)
    for (let i = 0; i < TOKEN_MISS_LIMIT; i++) await recordTokenMiss(req("4.4.4.4"), store)
    expect(await tokenLookupsBlocked(req("4.4.4.4"), store, "calendar")).toBe(false)
  })

  it("limits each valid link on its own, per use", async () => {
    const store = memoryStore()
    for (let i = 0; i < TOKEN_USE_LIMITS.withdraw; i++) expect(await tokenUseAllowed("tok-a", "withdraw", store)).toBe(true)
    expect(await tokenUseAllowed("tok-a", "withdraw", store)).toBe(false)
    // Another link, and another use of the same link, are not affected.
    expect(await tokenUseAllowed("tok-b", "withdraw", store)).toBe(true)
    expect(await tokenUseAllowed("tok-a", "read", store)).toBe(true)
  })

  it("keys a link by its hash, never the token itself", async () => {
    const keys: string[] = []
    const base = memoryStore()
    const store = { hit: (k: string, w: number) => { keys.push(k); return base.hit(k, w) }, peek: base.peek }
    await tokenUseAllowed("secret-token-value", "read", store)
    expect(keys).toHaveLength(1)
    expect(keys[0]).not.toContain("secret-token-value")
    expect(keys[0]).toMatch(/^reg-token-read-link:[0-9a-f]{64}$/)
  })

  it("thresholds are the agreed ones", () => {
    expect(TOKEN_MISS_LIMIT).toBe(20)
    // Existing families keep their agreed thresholds; the organisation page's renewal has its own
    // key (`renew`), added for #1429 rather than tightening or reusing an existing one.
    expect(TOKEN_USE_LIMITS).toEqual({ read: 60, withdraw: 30, renew: 5, availability: 30, answers: 30, roster: 60, calendar: 60, swaps: 60, swap: 30, limits: 30, replacementPool: 60, replacementPoolJoin: 30, replacementPoolLeave: 60, replacementCallAccept: 20, replacementCallStop: 30, availabilityLink: 60, availabilityAnswer: 30, series: 30, absence: 20, handover: 5, handoverOffer: 60, handoverAction: 20, language: 30, teamNotes: 60, teamNote: 20, tasks: 60, task: 120 })
  })

  it("counts every family's failed lookups fail-closed: a broken store never opens link guessing", () => {
    for (const route of Object.values(MISS_ROUTES)) expect(FAIL_CLOSED_ROUTES.has(route), route).toBe(true)
  })
})
