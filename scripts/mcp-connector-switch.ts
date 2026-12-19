// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The operator's platform-wide switch of the organiser MCP connector (#1742, audit A4).
 *
 *   DATABASE_URL=… npx tsx scripts/mcp-connector-switch.ts status
 *   DATABASE_URL=… npx tsx scripts/mcp-connector-switch.ts off
 *   DATABASE_URL=… npx tsx scripts/mcp-connector-switch.ts on
 *
 * - off: closes the connector and deletes every grant of every organisation, with its codes and
 *   tokens, in one transaction. The incident switch: nothing issued before survives it.
 * - on: opens the connector from now (`since`, from the database clock). Codes and token families
 *   issued before are refused even if a grant was left behind; each organiser consents again.
 *   Changes nothing when the connector is already open.
 * - status: prints the stored value and the number of grants, changes nothing.
 *
 * Never write `mcp.organiserConnector` by hand: a value without `since` keeps the connector closed
 * (src/lib/mcp-global-switch.ts).
 */
import { PrismaClient } from "../src/generated/prisma/client"
import { pgAdapter } from "../src/lib/prisma-adapter"
import { MCP_GLOBAL_SETTING_KEY, parseMcpGlobalSwitch, setMcpGlobalSwitch } from "../src/lib/mcp-global-switch"

const action = process.argv[2]
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required")
if (action !== "on" && action !== "off" && action !== "status") {
  console.error("Usage: npx tsx scripts/mcp-connector-switch.ts on|off|status")
  process.exit(2)
}

const prisma = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL) })

async function main() {
  if (action === "status") {
    const row = await prisma.platformSetting.findUnique({ where: { key: MCP_GLOBAL_SETTING_KEY } })
    const sw = parseMcpGlobalSwitch(row?.value)
    console.log(`Connector: ${sw.open ? `open since ${sw.since!.toISOString()}` : "closed"}; stored value: ${JSON.stringify(row?.value ?? null)}; grants: ${await prisma.mcpGrant.count()}`)
    return
  }
  const result = await prisma.$transaction((tx) => setMcpGlobalSwitch(tx, action === "on"))
  if (result.state === "opened") console.log(`Connector open since ${result.since.toISOString()}: older codes and tokens stay refused.`)
  else if (result.state === "already_open") console.log(`Connector already open since ${result.since.toISOString()}; nothing changed.`)
  else console.log(`Connector closed; ${result.deleted} grant(s) deleted with their tokens.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
