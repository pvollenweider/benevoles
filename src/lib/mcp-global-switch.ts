// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The operator's platform-wide switch of the organiser MCP connector (#1742, audit A4), stored in
 * `PlatformSetting` under MCP_GLOBAL_SETTING_KEY as `{ enabled: true, since: "<ISO date>" }`.
 *
 * `since` is when the connector was last switched on. Every code and every token family issued
 * before it is refused (`issuedSinceSwitch`): switching the connector off then on again never
 * brings back an authorisation from before, even when the off step forgot to delete it (a value
 * written by hand, a race with a consent). A value without a valid `since` counts as off: the
 * connector only opens with a date, so a hand-written `{ "enabled": true }` closes it instead of
 * reviving old tokens.
 *
 * The operator switches with `scripts/mcp-connector-switch.ts`, which writes the value and, when
 * switching off, deletes every grant in the same transaction (`setMcpGlobalSwitch`).
 *
 * No Prisma import: the operator script passes its own client.
 */

export const MCP_GLOBAL_SETTING_KEY = "mcp.organiserConnector"

export type McpGlobalSwitch = { open: boolean; since: Date | null }

export const MCP_SWITCH_CLOSED: McpGlobalSwitch = { open: false, since: null }

/** Reads the stored value: open only with `enabled: true` and a valid `since`. */
export function parseMcpGlobalSwitch(value: unknown): McpGlobalSwitch {
  if (!value || typeof value !== "object") return MCP_SWITCH_CLOSED
  const v = value as { enabled?: unknown; since?: unknown }
  if (v.enabled !== true || typeof v.since !== "string") return MCP_SWITCH_CLOSED
  const since = new Date(v.since)
  if (Number.isNaN(since.getTime())) return MCP_SWITCH_CLOSED
  return { open: true, since }
}

/** Whether something issued at `issuedAt` (a code, a token family's consent) may still be used. */
export function issuedSinceSwitch(issuedAt: Date, sw: McpGlobalSwitch): boolean {
  return sw.open && sw.since !== null && issuedAt.getTime() >= sw.since.getTime()
}

/** The value written when switching: on with the time it was switched on, off with no date. */
export function mcpGlobalSwitchValue(enabled: boolean, now: Date): { enabled: boolean; since: string | null } {
  return enabled ? { enabled: true, since: now.toISOString() } : { enabled: false, since: null }
}

type SwitchDb = {
  platformSetting: { upsert(args: { where: { key: string }; create: { key: string; value: object }; update: { value: object } }): Promise<unknown> }
  mcpGrant: { deleteMany(args: { where: Record<string, never> }): Promise<{ count: number }> }
}

/**
 * Switches the connector for the whole platform, in the caller's transaction. Off deletes every
 * grant, with its codes and tokens (cascade): switching on again asks every organiser to consent
 * again. Returns the number of grants deleted.
 */
export async function setMcpGlobalSwitch(tx: SwitchDb, enabled: boolean, now: Date = new Date()): Promise<number> {
  const value = mcpGlobalSwitchValue(enabled, now)
  await tx.platformSetting.upsert({ where: { key: MCP_GLOBAL_SETTING_KEY }, create: { key: MCP_GLOBAL_SETTING_KEY, value }, update: { value } })
  if (enabled) return 0
  return (await tx.mcpGrant.deleteMany({ where: {} })).count
}
