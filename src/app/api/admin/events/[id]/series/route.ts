// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminCreateSeries, adminEventTimeZone, adminSeriesView } from "@/lib/registration-series-admin"
import { SIGNUP_ID_MAX } from "@/lib/signup-limits"

/**
 * The event's series for its organisers (#1921). GET: who holds a usual slot and who could.
 * POST: preview, then start, the series of the slot of a registration of the event, for its
 * person. Org-scoped: another organisation's event or registration answers as unknown.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id } = await params
  const timeZone = await adminEventTimeZone(guard.db, id)
  if (!timeZone) return notFoundResponse()
  const view = await adminSeriesView(guard.db, id, timeZone, new Date())
  if (!view) return notFoundResponse()
  return NextResponse.json(view)
}

const schema = z.object({
  registrationId: z.string().min(1).max(SIGNUP_ID_MAX),
  untilDay: z.string().max(10).nullable().optional(),
  preview: z.boolean().optional(),
})

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { id } = await params
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Choisissez l'inscription de départ de la série." }, { status: 400 })
  const timeZone = await adminEventTimeZone(guard.db, id)
  if (!timeZone) return notFoundResponse()
  const result = await adminCreateSeries(guard.db, {
    eventId: id, registrationId: parsed.data.registrationId, untilDay: parsed.data.untilDay ?? null,
    preview: parsed.data.preview === true, timeZone, now: new Date(),
  })
  switch (result.kind) {
    case "not_found": return notFoundResponse("Cette inscription n'existe plus ou n'appartient pas à un créneau qui revient.")
    case "invalid_end": return NextResponse.json({ error: "Choisissez une dernière date dans la période du créneau." }, { status: 400 })
    case "exists": return NextResponse.json({ error: "Cette personne suit déjà ce créneau en série." }, { status: 409 })
    case "preview": return NextResponse.json({ preview: result.preview })
    case "created": return NextResponse.json({ seriesId: result.seriesId, produced: result.produced, closed: result.closed }, { status: 201 })
  }
}
