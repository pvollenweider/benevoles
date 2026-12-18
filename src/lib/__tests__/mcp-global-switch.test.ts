import { describe, expect, it, vi } from "vitest"
import { MCP_GLOBAL_SETTING_KEY, issuedSinceSwitch, mcpGlobalSwitchValue, parseMcpGlobalSwitch, setMcpGlobalSwitch } from "../mcp-global-switch"

// The operator's platform-wide switch of the organiser MCP connector (audit A4).
describe("parseMcpGlobalSwitch", () => {
  it("is open only with enabled: true and a valid since", () => {
    expect(parseMcpGlobalSwitch({ enabled: true, since: "2026-12-16T10:00:00.000Z" })).toEqual({ open: true, since: new Date("2026-12-16T10:00:00.000Z") })
  })

  it("is closed without a value, switched off, without a date, or with a date that is not one", () => {
    for (const value of [null, undefined, "on", [], { enabled: false, since: "2026-12-16T10:00:00.000Z" }, { enabled: true }, { enabled: true, since: null }, { enabled: true, since: "hier" }, { enabled: "true", since: "2026-12-16T10:00:00.000Z" }]) {
      expect(parseMcpGlobalSwitch(value), JSON.stringify(value)).toEqual({ open: false, since: null })
    }
  })
})

describe("issuedSinceSwitch", () => {
  const sw = parseMcpGlobalSwitch({ enabled: true, since: "2026-12-16T10:00:00.000Z" })

  it("accepts what was issued at or after the switch was turned on", () => {
    expect(issuedSinceSwitch(new Date("2026-12-16T10:00:00.000Z"), sw)).toBe(true)
    expect(issuedSinceSwitch(new Date("2026-12-16T10:00:01.000Z"), sw)).toBe(true)
  })

  it("refuses what was issued before, so switching off then on never revives an old token", () => {
    expect(issuedSinceSwitch(new Date("2026-12-16T09:59:59.999Z"), sw)).toBe(false)
  })

  it("refuses everything while closed", () => {
    expect(issuedSinceSwitch(new Date("2030-01-01T00:00:00.000Z"), parseMcpGlobalSwitch({ enabled: false }))).toBe(false)
  })
})

describe("setMcpGlobalSwitch", () => {
  const now = new Date("2026-12-16T10:00:00.000Z")
  const dbClock = new Date("2026-12-16T11:30:00.000Z")
  // A fake transaction: the first raw query reads the locked switch row, the second the database clock.
  const db = (stored: unknown = undefined) => {
    const queries: string[] = []
    return {
      queries,
      $queryRaw: vi.fn(async (q: TemplateStringsArray) => {
        const sql = q.join("?")
        queries.push(sql)
        if (sql.includes("PlatformSetting")) return stored === undefined ? [] : [{ value: stored }]
        return [{ now: dbClock }]
      }),
      platformSetting: { upsert: vi.fn(async () => ({})) },
      mcpGrant: { deleteMany: vi.fn(async () => ({ count: 4 })) },
    }
  }

  it("locks the switch row before anything else", async () => {
    const tx = db()
    await setMcpGlobalSwitch(tx, true)
    expect(tx.queries[0]).toMatch(/FROM "PlatformSetting" WHERE "key" = \? FOR UPDATE/)
  })

  it("off: writes the value and deletes every grant, in the caller's transaction", async () => {
    const tx = db({ enabled: true, since: "2026-12-01T00:00:00.000Z" })
    expect(await setMcpGlobalSwitch(tx, false, now)).toEqual({ state: "closed", deleted: 4 })
    expect(tx.platformSetting.upsert).toHaveBeenCalledWith({ where: { key: MCP_GLOBAL_SETTING_KEY }, create: { key: MCP_GLOBAL_SETTING_KEY, value: { enabled: false, since: null } }, update: { value: { enabled: false, since: null } } })
    expect(tx.mcpGrant.deleteMany).toHaveBeenCalledWith({ where: {} })
  })

  it("off when already closed still deletes leftover grants", async () => {
    const tx = db({ enabled: false, since: null })
    expect(await setMcpGlobalSwitch(tx, false, now)).toEqual({ state: "closed", deleted: 4 })
  })

  it("on: writes the time it was switched on, and deletes nothing", async () => {
    const tx = db()
    expect(await setMcpGlobalSwitch(tx, true, now)).toEqual({ state: "opened", since: now })
    expect(tx.platformSetting.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: { enabled: true, since: "2026-12-16T10:00:00.000Z" } } }))
    expect(tx.mcpGrant.deleteMany).not.toHaveBeenCalled()
    expect(parseMcpGlobalSwitch(mcpGlobalSwitchValue(true, now))).toEqual({ open: true, since: now })
  })

  it("on: takes since from the database clock, not the machine running the script", async () => {
    const tx = db()
    expect(await setMcpGlobalSwitch(tx, true)).toEqual({ state: "opened", since: dbClock })
    expect(tx.queries[1]).toMatch(/clock_timestamp\(\)/)
    expect(tx.platformSetting.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: { enabled: true, since: dbClock.toISOString() } } }))
  })

  it("on when already open changes nothing, so live tokens are not killed while their grants stay listed", async () => {
    const tx = db({ enabled: true, since: "2026-12-01T00:00:00.000Z" })
    expect(await setMcpGlobalSwitch(tx, true, now)).toEqual({ state: "already_open", since: new Date("2026-12-01T00:00:00.000Z") })
    expect(tx.platformSetting.upsert).not.toHaveBeenCalled()
    expect(tx.mcpGrant.deleteMany).not.toHaveBeenCalled()
  })

  it("on over a value without a date opens from now (that value counts as closed)", async () => {
    const tx = db({ enabled: true })
    expect(await setMcpGlobalSwitch(tx, true, now)).toEqual({ state: "opened", since: now })
  })
})
