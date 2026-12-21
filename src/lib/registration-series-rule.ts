// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Prisma } from "@/generated/prisma/client"
import { addDays } from "@/lib/shift-series"

/**
 * What a change of a recurring permanence does to the series that follow it (#1921), inside the
 * change's own transaction, after its shifts are locked (the production's lock order: shifts, then
 * the series rows), so no pass produces a date the change just removed.
 */

/** Only what is used, so the organisation-scoped client's transaction fits as well as the plain one. */
type Tx = {
  registrationSeries: { updateMany(args: Prisma.RegistrationSeriesUpdateManyArgs): Promise<{ count: number }> }
  $executeRaw(query: TemplateStringsArray, ...values: unknown[]): Prisma.PrismaPromise<number>
}
const LIVE = ["pending", "active"]

/**
 * The permanence stops from `from` (civil day): a series ends with it when the rule ends, or when
 * the series had not started yet; the others keep the dates before and end the day before.
 * Returns the number of series stopped.
 */
export async function stopSeriesWithRule(tx: Tx, input: { ruleId: string; from: string; ruleEnds: boolean; now: Date }): Promise<number> {
  const from = new Date(input.from)
  const { count } = await tx.registrationSeries.updateMany({
    where: { recurrenceId: input.ruleId, status: { in: LIVE }, ...(input.ruleEnds ? {} : { fromDay: { gte: from } }) },
    data: { status: "stopped", stoppedAt: input.now },
  })
  if (!input.ruleEnds) {
    await tx.registrationSeries.updateMany({
      // An open end too: it meant « until the permanence ends », now the day before `from`.
      where: { recurrenceId: input.ruleId, status: { in: LIVE }, OR: [{ untilDay: null }, { untilDay: { gte: from } }] },
      data: { untilDay: new Date(addDays(input.from, -1)) },
    })
  }
  return count
}

/**
 * The permanence moves to new hours (one shift a day, planChange refuses otherwise): its series
 * follow the new start, or they would no longer find their dates.
 */
export async function moveSeriesWithRule(tx: Tx, input: { ruleId: string; oldStart: string; newStart: string }): Promise<number> {
  if (input.oldStart === input.newStart) return 0
  // A person already following the new start (a series begun on a date moved earlier) keeps that
  // one; the old one is left as it is rather than breaking the one-live-series rule and, with it,
  // the organiser's change. With one shift a day, both find the same dates, and a date already
  // held is linked, never taken twice (registration-series-server.ts). Only an active series counts
  // (#1921): a pending one never blocks, and gives way to the active one when it is confirmed.
  return tx.$executeRaw`
    UPDATE "RegistrationSeries" AS s SET "startTime" = ${input.newStart}, "updatedAt" = now()
    WHERE s."recurrenceId" = ${input.ruleId} AND s."status" IN ('pending', 'active') AND s."startTime" = ${input.oldStart}
      AND NOT EXISTS (
        SELECT 1 FROM "RegistrationSeries" AS o
        WHERE o."volunteerId" = s."volunteerId" AND o."recurrenceId" = s."recurrenceId"
          AND o."startTime" = ${input.newStart} AND o."status" = 'active'
      )`
}
