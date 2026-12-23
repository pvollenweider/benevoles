// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor } from "@/lib/event-log"
import { adminEventTimeZone, adminStopSeries } from "@/lib/registration-series-admin"

/**
 * An organiser stops a series of the event (#1921): no date is added any more; with `removeAhead`,
 * its places still ahead are removed as « Retirer de leur créneau » does. Org-scoped.
 */
const schema = z.object({ removeAhead: z.boolean() })

export async function POST(req: Request, { params }: { params: Promise<{ id: string; seriesId: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id, seriesId } = await params
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Indiquez s'il faut aussi retirer les dates à venir." }, { status: 400 })
  const timeZone = await adminEventTimeZone(guard.db, id)
  if (!timeZone) return notFoundResponse()
  const result = await adminStopSeries(guard.db, adminActor(guard.session), {
    eventId: id, seriesId, removeAhead: parsed.data.removeAhead, timeZone, now: new Date(),
  })
  if (result.kind === "not_found") return notFoundResponse("Cette série est déjà arrêtée ou n'existe plus.")
  return NextResponse.json(result)
}
