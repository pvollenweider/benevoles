// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { prisma } from "@/lib/prisma"
import { emailEqualsInsensitive } from "@/lib/email-lookup"

/**
 * The case-insensitive email lookup against a real PostgreSQL (#1780): Prisma compiles it to ILIKE,
 * where an unescaped `_` matched any character, so `marie_dupont@…` found `marie.dupont@…`.
 */

const url = process.env.DATABASE_URL
const tag = `int-email-lookup-${Date.now()}`

describe.skipIf(!url)("case-insensitive email lookup", () => {
  let organizationId = ""

  beforeAll(async () => {
    const org = await prisma.organization.create({ data: { name: tag, slug: tag } })
    organizationId = org.id
    await prisma.volunteer.createMany({
      data: [
        { organizationId, firstName: "Marie", lastName: "Dupont", email: "marie.dupont@example.org" },
        { organizationId, firstName: "Luc", lastName: "Favre", email: "Luc_Favre@example.org" },
      ],
    })
  })

  afterAll(async () => {
    await prisma.volunteer.deleteMany({ where: { organizationId } })
    await prisma.organization.deleteMany({ where: { id: organizationId } })
  })

  const find = (email: string) =>
    prisma.volunteer.findFirst({ where: { organizationId, email: emailEqualsInsensitive(email) }, select: { email: true } })

  it("does not treat « _ » or « % » as a wildcard", async () => {
    expect(await find("marie_dupont@example.org")).toBeNull()
    expect(await find("marie%@example.org")).toBeNull()
  })

  it("still matches the same address whatever its case, underscore included", async () => {
    expect((await find("MARIE.DUPONT@example.org"))?.email).toBe("marie.dupont@example.org")
    expect((await find("luc_favre@example.org"))?.email).toBe("Luc_Favre@example.org")
  })
})
