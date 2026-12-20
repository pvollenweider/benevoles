import { describe, it, expect, vi } from "vitest"
import { isRetryableConflict, retryOnConflict } from "../db-conflict"
import { lockShifts } from "../registration-capacity"

const deadlock = { code: "P2010", meta: { driverAdapterError: { cause: { originalCode: "40P01" } } } }

describe("retryOnConflict (#1852)", () => {
  it("runs the transaction again after a deadlock, at most three times in all", async () => {
    const attempt = vi.fn().mockRejectedValueOnce(deadlock).mockRejectedValueOnce({ code: "P2034" }).mockResolvedValue("ok")
    expect(await retryOnConflict(attempt)).toBe("ok")
    expect(attempt).toHaveBeenCalledTimes(3)
  })

  it("gives up after the third attempt", async () => {
    const attempt = vi.fn().mockRejectedValue(deadlock)
    await expect(retryOnConflict(attempt)).rejects.toBe(deadlock)
    expect(attempt).toHaveBeenCalledTimes(3)
  })

  it("never runs again after any other error", async () => {
    const other = new Error("refused")
    const attempt = vi.fn().mockRejectedValue(other)
    await expect(retryOnConflict(attempt)).rejects.toBe(other)
    expect(attempt).toHaveBeenCalledOnce()
    expect(isRetryableConflict(other)).toBe(false)
    expect(isRetryableConflict({ code: "P2002" })).toBe(false)
  })
})

describe("lockShifts takes the events' key lock first (#1852)", () => {
  it("locks the events of the shifts, then the shifts, both in id order", async () => {
    const queryRaw = vi.fn().mockResolvedValue([])
    await lockShifts({ $queryRaw: queryRaw } as never, ["s2", "s1"])
    expect(queryRaw).toHaveBeenCalledTimes(2)
    const [events, shifts] = queryRaw.mock.calls.map((c) => (c[0] as TemplateStringsArray).join("?"))
    expect(events).toContain('FROM "Event"')
    expect(events).toContain("ORDER BY e.id FOR KEY SHARE")
    expect(shifts).toContain('FROM "Shift"')
    expect(shifts).toContain("ORDER BY id FOR UPDATE")
  })

  it("locks nothing for no shift", async () => {
    const queryRaw = vi.fn()
    await lockShifts({ $queryRaw: queryRaw } as never, [])
    expect(queryRaw).not.toHaveBeenCalled()
  })
})
