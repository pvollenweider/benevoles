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
  const db = () => ({
    platformSetting: { upsert: vi.fn(async () => ({})) },
    mcpGrant: { deleteMany: vi.fn(async () => ({ count: 4 })) },
  })

  it("off: writes the value and deletes every grant, in the caller's transaction", async () => {
    const tx = db()
    expect(await setMcpGlobalSwitch(tx, false, now)).toBe(4)
    expect(tx.platformSetting.upsert).toHaveBeenCalledWith({ where: { key: MCP_GLOBAL_SETTING_KEY }, create: { key: MCP_GLOBAL_SETTING_KEY, value: { enabled: false, since: null } }, update: { value: { enabled: false, since: null } } })
    expect(tx.mcpGrant.deleteMany).toHaveBeenCalledWith({ where: {} })
  })

  it("on: writes the time it was switched on, and deletes nothing", async () => {
    const tx = db()
    expect(await setMcpGlobalSwitch(tx, true, now)).toBe(0)
    expect(tx.platformSetting.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: { enabled: true, since: "2026-12-16T10:00:00.000Z" } } }))
    expect(tx.mcpGrant.deleteMany).not.toHaveBeenCalled()
    expect(parseMcpGlobalSwitch(mcpGlobalSwitchValue(true, now))).toEqual({ open: true, since: now })
  })
})
