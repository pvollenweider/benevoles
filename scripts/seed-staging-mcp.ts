// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Staging only (k8s/staging/README.md, #1742): opens the MCP connector and adds a second, fictitious
 * organisation with its owner and one event, for cross-tenant tests. Never run on production.
 *   DATABASE_URL=… ORG_B_PASSWORD=… npx tsx scripts/seed-staging-mcp.ts
 */
import bcrypt from "bcryptjs"
import { PrismaClient } from "../src/generated/prisma/client"
import { pgAdapter } from "../src/lib/prisma-adapter"
import { setMcpGlobalSwitch } from "../src/lib/mcp-global-switch"

const prisma = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL!) })

async function main() {
  if (!process.env.DATABASE_URL?.includes("staging")) throw new Error("staging database only")
  const password = process.env.ORG_B_PASSWORD
  if (!password) throw new Error("ORG_B_PASSWORD is required")
  // Open the connector (audit A4); an already open connector keeps its date and its tokens.
  await prisma.$transaction((tx) => setMcpGlobalSwitch(tx, true))
  // AI assistants are a beta capability (« aiAssistants »): open it, and the default organisation
  // takes part in the beta, so its owner can switch the assistants off and on again.
  await prisma.platformSetting.upsert({ where: { key: "beta.capabilities" }, update: { value: { open: ["aiAssistants"] } }, create: { key: "beta.capabilities", value: { open: ["aiAssistants"] } } })
  await prisma.organization.update({ where: { id: "default" }, data: { mcpEnabled: true, betaOptInAt: new Date() } })
  const orgB = await prisma.organization.upsert({ where: { slug: "autre-asso" }, update: {}, create: { slug: "autre-asso", name: "Autre association (fictive)", mcpEnabled: true } })
  await prisma.adminUser.upsert({
    where: { email: "org-b-admin@example.org" },
    update: { organizationId: orgB.id, role: "admin", isActive: true },
    create: { email: "org-b-admin@example.org", name: "Marc Favre", passwordHash: await bcrypt.hash(password, 12), role: "admin", organizationId: orgB.id, isActive: true },
  })
  const start = new Date(Date.UTC(2027, 4, 1))
  const existing = await prisma.event.findFirst({ where: { organizationId: orgB.id, slug: "secret-b" } })
  if (!existing) {
    await prisma.event.create({ data: { organizationId: orgB.id, slug: "secret-b", title: "Événement privé de l'autre association", startDate: start, endDate: start } })
  }
  console.log("✓ MCP open on staging; organisation « autre-asso » ready")
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
