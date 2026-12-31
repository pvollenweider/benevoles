// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { PUBLIC_ORG_WHERE } from "@/lib/org-approval"
import { NextResponse } from "next/server"
import { notFoundResponse } from "@/lib/api-error"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"
import { PUBLIC_LIST_WHERE } from "@/lib/event-visibility"
import { publicShifts } from "@/lib/role-assignment"
import { openHorizonDay } from "@/lib/registration-window"
import { orgTimeZone } from "@/lib/time-zone"

const say = frenchAnswers("volunteerAnswers")

/**
 * Public list of an organization's events: published and listed ones only (#414), scoped to the
 * organization of the host (x-org-slug) or of `?org=`. Never a list across organizations.
 */
export async function GET() {
  // The organization the proxy resolved (src/lib/org-subdomain.ts): from the host, or from
  // `?org=` only where that is allowed. Never read from the query here.
  const orgSlug = (await headers()).get("x-org-slug")
  if (!orgSlug) return notFoundResponse(say("orgNotFound"))

  const events = await prisma.event.findMany({
    where: { ...PUBLIC_LIST_WHERE, organization: { slug: orgSlug, ...PUBLIC_ORG_WHERE } },
    include: {
      organization: { select: { timeZone: true } },
      shifts: {
        where: { status: { in: ["open", "full"] } },
        include: { registrations: { where: { status: "active" } } },
      },
    },
    orderBy: { startDate: "asc" },
  })

  const now = new Date()
  const result = events.map((event) => {
    // Roles assigned by the organisation only (#1145) are not counted: no total reveals them.
    // Nor the shifts beyond the rolling window (#1922): no total counts dates nobody can see yet.
    const horizon = openHorizonDay(now, event.openWeeksAhead, orgTimeZone(event.organization))
    const shifts = publicShifts(event.shifts).filter((s) => horizon === null || s.date.toISOString().slice(0, 10) <= horizon)
    const totalCapacity = shifts.reduce((s, sh) => s + sh.capacity, 0)
    const totalRegistered = shifts.reduce((s, sh) => s + sh.registrations.length, 0)
    return {
      id: event.id,
      slug: event.slug,
      title: event.title,
      description: event.description,
      location: event.location,
      startDate: event.startDate,
      endDate: event.endDate,
      totalCapacity,
      totalRegistered,
      spotsLeft: totalCapacity - totalRegistered,
    }
  })

  return NextResponse.json(result)
}
