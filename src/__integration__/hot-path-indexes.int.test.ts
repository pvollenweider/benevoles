// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, afterAll } from "vitest"
import { prisma } from "@/lib/prisma"

/**
 * Hot foreign keys and the retention purge have an index of their own (#1830): Postgres does not
 * index foreign keys by itself, so without these the event and member filters, the cascades of a
 * deletion and the nightly purge of DeliveryOutcome scan whole tables.
 */
const url = process.env.DATABASE_URL

describe.skipIf(!url)("indexes on hot paths (#1830)", () => {
  afterAll(async () => { await prisma.$disconnect() })

  it("exist on the migrated schema, on the expected column", async () => {
    const rows = await prisma.$queryRaw<{ indexname: string; indexdef: string }[]>`
      SELECT indexname, indexdef FROM pg_indexes
      WHERE schemaname = current_schema()
        AND indexname IN ('Shift_eventId_idx', 'Registration_eventId_idx', 'Registration_volunteerId_idx', 'DeliveryOutcome_createdAt_idx')
      ORDER BY indexname`
    expect(rows.map((r) => [r.indexname, r.indexdef.replace(/^.* USING btree /, "")])).toEqual([
      ["DeliveryOutcome_createdAt_idx", `("createdAt")`],
      ["Registration_eventId_idx", `("eventId")`],
      ["Registration_volunteerId_idx", `("volunteerId")`],
      ["Shift_eventId_idx", `("eventId")`],
    ])
  })

  it("is what the planner uses for a shift lookup by event", async () => {
    const plan = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL enable_seqscan = off")
      return tx.$queryRawUnsafe<{ "QUERY PLAN": string }[]>(`EXPLAIN SELECT id FROM "Shift" WHERE "eventId" = 'x'`)
    })
    expect(plan.map((r) => r["QUERY PLAN"]).join("\n")).toContain("Shift_eventId_idx")
  })
})
