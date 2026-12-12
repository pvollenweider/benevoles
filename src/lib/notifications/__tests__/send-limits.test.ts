import { describe, it, expect, vi } from "vitest"
import { memoryStore } from "@/lib/rate-limit"
import { alertRefusedAtRequest, DEFAULT_SEND_LIMITS, recipientWindowKey, sendCategory, sendLimits, sendWindows, takeSendAllowance, type SendLimits } from "../send-limits"

const tight: SendLimits = { orgPerMinute: 3, orgPerDay: 5, orgBulkPerDay: 2, orgBulkPerDayUnreviewed: 1, orgAccountPerDay: 1, globalPerMinute: 10, recipientPerHour: 2, recipientPerSourcePerHour: 1, signupConfirmationsPerHour: 3 }

describe("email sending limits (#810)", () => {
  it("sorts kinds into bulk, account and automatic", () => {
    expect(sendCategory("targeted_message")).toBe("bulk")
    expect(sendCategory("member_invite")).toBe("bulk")
    expect(sendCategory("open_shifts")).toBe("bulk")
    // A password reset is public-triggered: per-recipient cap, not the organisation's account cap.
    expect(sendCategory("password_reset")).toBe("automatic")
    expect(sendCategory("admin_invite")).toBe("account")
    expect(sendCategory("registration_confirmation")).toBe("automatic")
    expect(sendCategory("reminder_j1")).toBe("automatic")
  })

  it("reads each limit from its variable when it is a positive integer, else keeps the default", () => {
    expect(sendLimits({})).toEqual(DEFAULT_SEND_LIMITS)
    const l = sendLimits({ EMAIL_LIMIT_ORG_PER_MINUTE: "30", EMAIL_LIMIT_GLOBAL_PER_MINUTE: "0", EMAIL_LIMIT_ORG_PER_DAY: "abc" })
    expect(l.orgPerMinute).toBe(30)
    expect(l.globalPerMinute).toBe(DEFAULT_SEND_LIMITS.globalPerMinute)
    expect(l.orgPerDay).toBe(DEFAULT_SEND_LIMITS.orgPerDay)
  })

  it("counts every email of an organisation, members included, and only the global rate for platform emails", () => {
    expect(sendWindows("org-1", "registration_confirmation", tight).map((w) => w.name)).toEqual(["global_per_minute", "org_per_minute", "org_per_day"])
    expect(sendWindows("org-1", "targeted_message", tight).map((w) => w.name)).toContain("org_bulk_per_day")
    expect(sendWindows("org-1", "admin_invite", tight).map((w) => w.name)).toContain("org_account_per_day")
    expect(sendWindows("org-1", "registration_link_resend", tight, "a@b.ch").map((w) => w.name)).toEqual(["recipient_per_hour", "global_per_minute", "org_per_minute", "org_per_day"])
    // The recipient is never stored as such: only a hash in the key.
    expect(sendWindows("org-1", "registration_link_resend", tight, "a@b.ch")[0].key).not.toContain("a@b.ch")
    // A password reset takes its per-recipient cap when it is requested (src/lib/password-recovery.ts):
    // delivery does not count it a second time, the other windows still apply.
    expect(sendWindows("org-1", "password_reset", tight, "a@b.ch").map((w) => w.name)).toEqual(["global_per_minute", "org_per_minute", "org_per_day"])
    expect(recipientWindowKey(" A@B.ch", "password_reset")).toBe(recipientWindowKey("a@b.ch", "password_reset"))
    expect(recipientWindowKey("a@b.ch", "password_reset")).not.toContain("a@b.ch")
    expect(sendWindows(null, "release_available", tight).map((w) => w.name)).toEqual(["global_per_minute"])
  })

  it("caps the reactivation link per recipient: the public form can name any administrator's address", () => {
    expect(sendWindows("org-1", "org_reactivation", tight, "a@b.ch").map((w) => w.name)).toEqual(["recipient_per_hour", "global_per_minute", "org_per_minute", "org_per_day"])
    expect(sendWindows("org-1", "org_reactivation", tight, "a@b.ch")[0].key).not.toContain("a@b.ch")
  })

  it("holds an email over the per-minute rate, with when to try again, and alerts once", async () => {
    const store = memoryStore()
    const alert = vi.fn()
    const results = []
    for (let i = 0; i < 5; i++) results.push(await takeSendAllowance("org-1", "registration_confirmation", { store, limits: tight, alert }))
    expect(results.slice(0, 3).every((r) => r.ok)).toBe(true)
    expect(results[3]).toMatchObject({ ok: false, limit: "org_per_minute" })
    expect((results[3] as { retryAfterMs: number }).retryAfterMs).toBeGreaterThan(0)
    expect(results[4].ok).toBe(false)
    expect(alert).toHaveBeenCalledTimes(1)
    expect(alert).toHaveBeenCalledWith("org_per_minute", "org-1")
  })

  it("caps bulk emails per day separately from the rest", async () => {
    const store = memoryStore()
    const limits = { ...tight, orgPerMinute: 100, orgPerDay: 100 }
    expect((await takeSendAllowance("org-1", "targeted_message", { store, limits, alert: vi.fn() })).ok).toBe(true)
    expect((await takeSendAllowance("org-1", "targeted_message", { store, limits, alert: vi.fn() })).ok).toBe(true)
    expect(await takeSendAllowance("org-1", "targeted_message", { store, limits, alert: vi.fn() })).toMatchObject({ ok: false, limit: "org_bulk_per_day" })
    // An automatic email (a registration confirmation) still goes.
    expect((await takeSendAllowance("org-1", "registration_confirmation", { store, limits, alert: vi.fn() })).ok).toBe(true)
  })

  it("keeps organisations apart, and lets an email go if the store fails", async () => {
    const store = memoryStore()
    for (let i = 0; i < 3; i++) await takeSendAllowance("org-1", "reminder_j1", { store, limits: tight, alert: vi.fn() })
    expect((await takeSendAllowance("org-2", "reminder_j1", { store, limits: tight, alert: vi.fn() })).ok).toBe(true)
    const broken = { hit: vi.fn().mockRejectedValue(new Error("db down")), peek: vi.fn() }
    expect(await takeSendAllowance("org-1", "reminder_j1", { store: broken, limits: tight, alert: vi.fn() })).toEqual({ ok: true })
  })

  // Security review of #817: a held email retried every minute must not count again.
  it("counts only the emails that go: held ones and their retries use up nothing", async () => {
    const store = memoryStore()
    const limits = { ...tight, orgPerDay: 100 }
    for (let i = 0; i < 3; i++) expect((await takeSendAllowance("org-1", "reminder_j1", { store, limits, alert: vi.fn() })).ok).toBe(true)
    for (let i = 0; i < 20; i++) expect((await takeSendAllowance("org-1", "reminder_j1", { store, limits, alert: vi.fn() })).ok).toBe(false)
    expect((await store.peek("email:org:org-1:day"))?.count).toBe(3)
    expect((await store.peek("email:global:minute"))?.count).toBe(3)
  })

  // Security review of #817: password resets requested in a loop must not block account recovery.
  it("caps public-triggered emails per recipient, before the organisation's windows", async () => {
    const store = memoryStore()
    const limits = { ...tight, orgPerMinute: 100, orgPerDay: 100 }
    const reset = (email: string) => takeSendAllowance("org-1", "registration_link_resend", { store, limits, recipientEmail: email, alert: vi.fn() })
    expect((await reset("victim@example.org")).ok).toBe(true)
    expect((await reset("Victim@Example.org ")).ok).toBe(true)
    // Dropped, not held: a flood must not queue up and trickle out in front of a real request.
    expect(await reset("victim@example.org")).toMatchObject({ ok: false, limit: "recipient_per_hour", drop: true })
    for (let i = 0; i < 10; i++) await reset("victim@example.org")
    // The flood used two emails of the organisation's day, no more; another administrator still resets.
    expect((await store.peek("email:org:org-1:day"))?.count).toBe(2)
    expect((await reset("other-volunteer@example.org")).ok).toBe(true)
    // An admin invitation is not touched by any of it.
    expect((await takeSendAllowance("org-1", "admin_invite", { store, limits, alert: vi.fn() })).ok).toBe(true)
  })

  // #1253: the confirmation of a sign-up by email is what keeps one mailbox from being flooded
  // when the address limit counts per connection (src/lib/signup-limits.ts).
  it("caps the sign-up confirmation email per recipient: dropped, never held for a later hour", async () => {
    const store = memoryStore()
    const limits = { ...tight, orgPerMinute: 100, orgPerDay: 100 }
    const confirm = (email: string) => takeSendAllowance("org-1", "signup_email_confirmation", { store, limits, recipientEmail: email, alert: vi.fn() })
    for (let i = 0; i < limits.recipientPerHour; i++) expect((await confirm("victim@example.org")).ok).toBe(true)
    expect(await confirm("Victim@Example.org")).toMatchObject({ ok: false, limit: "recipient_per_hour", drop: true })
    expect((await confirm("other@example.org")).ok).toBe(true)
  })

  // Security review of #817: a failing alert marker must not turn a held email into a sent one.
  it("keeps a held email held when recording the alert fails, and lets it go only if the windows cannot be read", async () => {
    const full = { peek: vi.fn().mockResolvedValue({ count: 99, msLeft: 30_000 }), hit: vi.fn().mockRejectedValue(new Error("db down")) }
    expect(await takeSendAllowance("org-1", "reminder_j1", { store: full, limits: tight, alert: vi.fn() })).toMatchObject({ ok: false, limit: "global_per_minute" })
    const unreadable = { peek: vi.fn().mockRejectedValue(new Error("db down")), hit: vi.fn() }
    expect(await takeSendAllowance("org-1", "reminder_j1", { store: unreadable, limits: tight, alert: vi.fn() })).toEqual({ ok: true })
    // Allowed, but counting fails: it still goes.
    const empty = { peek: vi.fn().mockResolvedValue(null), hit: vi.fn().mockRejectedValue(new Error("db down")) }
    expect(await takeSendAllowance("org-1", "reminder_j1", { store: empty, limits: tight, alert: vi.fn() })).toEqual({ ok: true })
  })
})

// Security review of #819: the per-recipient cap has a window per address; a flood over many
// addresses must still give a single alert per limit, organisation and hour.
describe("operator alert gate (#810)", () => {
  it("lets one alert through per key and hour, whatever the number of addresses", async () => {
    const { alertKey, firstAlertOfKey } = await import("../send-limits")
    const store = memoryStore()
    const key = alertKey("recipient_per_hour", "org-1", new Date("2026-10-09T10:15:00Z"))
    expect(key).toBe("email-limit:recipient_per_hour:org-1:2026-10-09T10")
    expect(await firstAlertOfKey(key, store)).toBe(true)
    for (let i = 0; i < 50; i++) expect(await firstAlertOfKey(key, store)).toBe(false)
    // Another organisation or hour has its own alert.
    expect(await firstAlertOfKey(alertKey("recipient_per_hour", "org-2", new Date("2026-10-09T10:15:00Z")), store)).toBe(true)
    expect(await firstAlertOfKey(alertKey("recipient_per_hour", "org-1", new Date("2026-10-09T11:00:00Z")), store)).toBe(true)
    // A broken store gives no alert rather than a flood.
    expect(await firstAlertOfKey(key, { hit: vi.fn().mockRejectedValue(new Error("db down")), peek: vi.fn() })).toBe(false)
  })

  it("alerts the operator once per window for requests refused at request time", async () => {
    const store = memoryStore()
    const alert = vi.fn()
    for (let i = 0; i < 3; i++) await alertRefusedAtRequest("org-1", "password_reset", "victim@example.org", { store, alert })
    expect(alert).toHaveBeenCalledOnce()
    expect(alert).toHaveBeenCalledWith("recipient_per_hour", "org-1")
    // A store that fails never fails the request.
    await expect(alertRefusedAtRequest("org-1", "password_reset", "x@example.org", { store: { peek: vi.fn(), hit: vi.fn().mockRejectedValue(new Error("db down")) }, alert })).resolves.toBeUndefined()
  })

  it("reads every window of an email in one call when the store can, with the same decisions as one read per window", async () => {
    const batched = memoryStore()
    const peekMany = vi.spyOn(batched, "peekMany")
    const peek = vi.spyOn(batched, "peek")
    const single = memoryStore()
    delete single.peekMany
    const run = async (store: typeof batched) => {
      const out = []
      for (let i = 0; i < 5; i++) out.push(await takeSendAllowance("org-1", "registration_confirmation", { store, limits: tight, alert: vi.fn(), recipientEmail: "a@example.org" }))
      return out
    }
    const a = await run(batched)
    const b = await run(single)
    expect(a.map((r) => r.ok)).toEqual(b.map((r) => r.ok))
    expect(peekMany).toHaveBeenCalledTimes(5)
    expect(peek).not.toHaveBeenCalled()
  })
})

describe("bulk cap of an automatically validated space not yet reviewed", () => {
  const bulk = (w: { name: string }[]) => w.filter((x) => x.name.startsWith("org_bulk_per_day"))

  it("defaults to 100 a day, read from its own variable", () => {
    expect(DEFAULT_SEND_LIMITS.orgBulkPerDayUnreviewed).toBe(100)
    expect(DEFAULT_SEND_LIMITS.orgBulkPerDay).toBe(2000)
    expect(sendLimits({ EMAIL_LIMIT_ORG_BULK_PER_DAY_UNREVIEWED: "40" }).orgBulkPerDayUnreviewed).toBe(40)
    expect(sendLimits({ EMAIL_LIMIT_ORG_BULK_PER_DAY_UNREVIEWED: "-3" }).orgBulkPerDayUnreviewed).toBe(100)
  })

  it("lowers only the bulk window, in the same window as the normal cap", () => {
    const limits = sendLimits({})
    const normal = sendWindows("org-1", "targeted_message", limits)
    const reduced = sendWindows("org-1", "targeted_message", limits, null, { unreviewedAutoApproval: true })
    expect(bulk(normal)).toEqual([{ key: "email:org:org-1:bulk:day", windowMs: 86_400_000, limit: 2000, name: "org_bulk_per_day" }])
    expect(bulk(reduced)).toEqual([{ key: "email:org:org-1:bulk:day", windowMs: 86_400_000, limit: 100, name: "org_bulk_per_day_unreviewed" }])
    // Every other window is unchanged.
    expect(reduced.filter((w) => !w.name.startsWith("org_bulk"))).toEqual(normal.filter((w) => !w.name.startsWith("org_bulk")))
  })

  it("leaves automatic, account and public emails alone", () => {
    const limits = sendLimits({})
    for (const kind of ["registration_confirmation", "reminder_j1", "admin_invite", "registration_link_resend"] as const) {
      expect(sendWindows("org-1", kind, limits, "a@b.ch", { unreviewedAutoApproval: true })).toEqual(sendWindows("org-1", kind, limits, "a@b.ch"))
    }
  })

  it("follows the variable, and never raises a normal cap set lower", () => {
    expect(bulk(sendWindows("org-1", "open_shifts", sendLimits({ EMAIL_LIMIT_ORG_BULK_PER_DAY_UNREVIEWED: "250" }), null, { unreviewedAutoApproval: true }))[0]).toMatchObject({ limit: 250, name: "org_bulk_per_day_unreviewed" })
    expect(bulk(sendWindows("org-1", "open_shifts", sendLimits({ EMAIL_LIMIT_ORG_BULK_PER_DAY: "50" }), null, { unreviewedAutoApproval: true }))[0]).toMatchObject({ limit: 50, name: "org_bulk_per_day" })
  })

  it("holds the bulk email over the reduced cap, names that limit, and the count carries over after the review", async () => {
    const store = memoryStore()
    const limits = { ...tight, orgPerMinute: 100, orgPerDay: 100, orgBulkPerDay: 4, orgBulkPerDayUnreviewed: 2 }
    const alert = vi.fn()
    const send = (unreviewedAutoApproval: boolean, kind: "targeted_message" | "registration_confirmation" = "targeted_message") =>
      takeSendAllowance("org-1", kind, { store, limits, alert, unreviewedAutoApproval })
    expect((await send(true)).ok).toBe(true)
    expect((await send(true)).ok).toBe(true)
    expect(await send(true)).toMatchObject({ ok: false, limit: "org_bulk_per_day_unreviewed" })
    expect(alert).toHaveBeenCalledWith("org_bulk_per_day_unreviewed", "org-1")
    // An automatic email still goes.
    expect((await send(true, "registration_confirmation")).ok).toBe(true)
    // Reviewed: the normal cap, on the same count (2 already sent, 2 more allowed, not 4).
    expect((await send(false)).ok).toBe(true)
    expect((await send(false)).ok).toBe(true)
    expect(await send(false)).toMatchObject({ ok: false, limit: "org_bulk_per_day" })
    // The normal cap reached later in the same window still alerts, once.
    expect(alert.mock.calls).toEqual([["org_bulk_per_day_unreviewed", "org-1"], ["org_bulk_per_day", "org-1"]])
    expect((await store.peek("email:org:org-1:bulk:day"))?.count).toBe(4)
  })
})
