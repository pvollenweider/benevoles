// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { OrgScopedPrisma } from "./prisma-org"
import { returningVolunteerIds } from "./volunteer-hours"

/**
 * The volunteers of an event who are « returning » (#557): one of their counted registrations on
 * another event of the organisation, of the same kind (#2049), starts earlier. Only these volunteers and earlier events are
 * read, one row per volunteer and event (#1840), not the organisation's whole history.
 */
export async function loadReturningVolunteerIds(
  db: OrgScopedPrisma,
  event: { id: string; kind: string; startDate: Date },
  volunteerIds: string[],
): Promise<Set<string>> {
  const ids = [...new Set(volunteerIds)]
  if (ids.length === 0) return new Set()
  const rows = await db.registration.findMany({
    where: {
      status: "active",
      outsideVolunteering: false,
      shift: { status: { not: "cancelled" } },
      eventId: { not: event.id },
      volunteerId: { in: ids },
      event: { kind: event.kind, startDate: { lt: event.startDate } },
    },
    select: { volunteerId: true, eventId: true, event: { select: { startDate: true } } },
    distinct: ["volunteerId", "eventId"],
  })
  return returningVolunteerIds(rows.map((r) => ({ volunteerId: r.volunteerId, eventId: r.eventId, eventStart: r.event.startDate })), event.id, event.startDate)
}
