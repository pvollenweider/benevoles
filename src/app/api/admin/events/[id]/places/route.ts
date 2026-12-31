// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logEvent } from "@/lib/event-log"
import { workloadProtectionOffered, WORKLOAD_NOT_OFFERED } from "@/lib/workload-policy-data"
import { orderedPlaces, placeName, placeNameTaken, PLACE_NAME_MAX } from "@/lib/places"
import { frenchPlaces } from "@/lib/places-answer"

const say = frenchAnswers("planningAnswers")

/**
 * The places of an event (#1171, lot 2): where missions happen, for the travel margin of the
 * workload protection. GET lists them, archived ones included; POST adds one at the end. Names are
 * unique among the active places (case and spaces ignored), also enforced by the database.
 */

const PLACE_SELECT = { id: true, name: true, displayOrder: true, archivedAt: true } as const

const isUniqueViolation = (e: unknown) => (e as { code?: string } | null)?.code === "P2002"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard
  const { id } = await params
  const event = await db.event.findFirst({ where: { id }, select: { id: true, workloadProtectionEnabled: true } })
  if (!event) return notFoundResponse()
  if (!(await workloadProtectionOffered(guard.organizationId, event))) return NextResponse.json({ error: WORKLOAD_NOT_OFFERED }, { status: 403 })
  const places = await db.eventPlace.findMany({ where: { eventId: id }, select: PLACE_SELECT })
  return NextResponse.json({ places: orderedPlaces(places) })
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard
  const { id } = await params

  const body = await req.json().catch(() => null)
  const name = placeName((body as { name?: unknown } | null)?.name)
  if (!name) return NextResponse.json({ error: say("place.name", { max: PLACE_NAME_MAX }), field: "name" }, { status: 400 })

  const event = await db.event.findFirst({ where: { id }, select: { id: true, workloadProtectionEnabled: true } })
  if (!event) return notFoundResponse()
  if (!(await workloadProtectionOffered(guard.organizationId, event))) return NextResponse.json({ error: WORKLOAD_NOT_OFFERED }, { status: 403 })

  const existing = await db.eventPlace.findMany({ where: { eventId: id }, select: PLACE_SELECT })
  if (placeNameTaken(existing, name)) return NextResponse.json({ error: frenchPlaces("refused.nameTaken"), field: "name" }, { status: 409 })
  let place
  try {
    place = await db.eventPlace.create({
      data: { eventId: id, name, displayOrder: existing.reduce((n, p) => Math.max(n, p.displayOrder + 1), 0) },
      select: PLACE_SELECT,
    })
  } catch (e) {
    // Two organisers adding the same name at once: the database's index decides.
    if (isUniqueViolation(e)) return NextResponse.json({ error: frenchPlaces("refused.nameTaken"), field: "name" }, { status: 409 })
    throw e
  }
  await logEvent({ eventId: id, actor: adminActor(guard.session), action: "place.created", entityType: "EventPlace", entityId: place.id, changes: { name: { from: null, to: place.name } } })
  return NextResponse.json({ place }, { status: 201 })
}
