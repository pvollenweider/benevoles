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
 * switching off, deletes every grant in the same transaction (`setMcpGlobalSwitch`). Switching on
 * an open connector changes nothing; `since` comes from the database clock.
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
  $queryRaw(query: TemplateStringsArray, ...values: unknown[]): Promise<unknown>
  platformSetting: { upsert(args: { where: { key: string }; create: { key: string; value: object }; update: { value: object } }): Promise<unknown> }
  mcpGrant: { deleteMany(args: { where: Record<string, never> }): Promise<{ count: number }> }
}

export type McpSwitchResult =
  | { state: "opened"; since: Date }
  | { state: "already_open"; since: Date }
  | { state: "closed"; deleted: number }

/**
 * Switches the connector for the whole platform, in the caller's transaction.
 *
 * - The switch row is locked first (`FOR UPDATE`): a consent, which reads it `FOR SHARE`, and a
 *   second run of the script wait for this one.
 * - On, when the connector is already open, changes nothing. Moving `since` forward would kill
 *   every token while leaving the grants listed as valid under « Assistants IA ».
 * - On otherwise takes `since` from the database clock, read after the lock, so the date does not
 *   depend on the clock of the machine running the script. `now` overrides it in tests only.
 * - Off deletes every grant, with its codes and tokens (cascade), even when already closed, so
 *   leftovers go too: switching on again asks every organiser to consent again.
 */
export async function setMcpGlobalSwitch(tx: SwitchDb, enabled: boolean, now?: Date): Promise<McpSwitchResult> {
  const rows = (await tx.$queryRaw`SELECT "value" FROM "PlatformSetting" WHERE "key" = ${MCP_GLOBAL_SETTING_KEY} FOR UPDATE`) as { value: unknown }[]
  const current = parseMcpGlobalSwitch(rows[0]?.value)
  if (enabled && current.open) return { state: "already_open", since: current.since! }
  const at = now ?? ((await tx.$queryRaw`SELECT clock_timestamp() AS "now"`) as { now: Date }[])[0].now
  const value = mcpGlobalSwitchValue(enabled, at)
  await tx.platformSetting.upsert({ where: { key: MCP_GLOBAL_SETTING_KEY }, create: { key: MCP_GLOBAL_SETTING_KEY, value }, update: { value } })
  if (enabled) return { state: "opened", since: at }
  return { state: "closed", deleted: (await tx.mcpGrant.deleteMany({ where: {} })).count }
}
