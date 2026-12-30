// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { OrgScopedPrisma } from "./prisma-org"

/** How many events the dashboard lists, the most recent first. */
export const DASHBOARD_RECENT_EVENTS = 10

const LIVE_SHIFT = { status: { not: "cancelled" } } as const

/**
 * The figures of the dashboard (#1840). Totals come from counts and sums in the database; only
 * the events the page lists are read with their shifts, and their registrations as ids. The page
 * used to read every event the organisation ever had, with every shift and every active
 * registration as full rows, and every member, only to add them up.
 */
export async function loadDashboardStats(db: OrgScopedPrisma, now: Date) {
  const [totalEvents, publishedEvents, upcomingEvents, capacity, totalRegistered, totalMembers, membersWithEmail, volunteers, recentEvents] = await Promise.all([
    db.event.count(),
    db.event.count({ where: { publicStatus: "published" } }),
    db.event.count({ where: { publicStatus: "published", endDate: { gte: now } } }),
    db.shift.aggregate({ where: LIVE_SHIFT, _sum: { capacity: true } }),
    db.registration.count({ where: { status: "active", shift: LIVE_SHIFT } }),
    db.volunteer.count(),
    // An empty address counts as none, as before.
    db.volunteer.count({ where: { AND: [{ email: { not: null } }, { email: { not: "" } }] } }),
    // Volunteers only: a person who only holds places outside volunteering (#1929) or in
    // activities (#2049) is not one.
    db.registration.findMany({ where: { status: "active", outsideVolunteering: false, event: { kind: "benevolat" } }, select: { volunteerId: true }, distinct: ["volunteerId"] }),
    db.event.findMany({
      where: { shifts: { some: LIVE_SHIFT } },
      select: {
        id: true,
        title: true,
        startDate: true,
        shifts: { where: LIVE_SHIFT, select: { capacity: true, registrations: { where: { status: "active" }, select: { id: true } } } },
      },
      orderBy: { startDate: "desc" },
      take: DASHBOARD_RECENT_EVENTS,
    }),
  ])
  const totalCapacity = capacity._sum.capacity ?? 0
  return {
    totalEvents,
    publishedEvents,
    upcomingEvents,
    totalCapacity,
    totalRegistered,
    fillRate: totalCapacity > 0 ? Math.round((totalRegistered / totalCapacity) * 100) : 0,
    totalMembers,
    membersWithEmail,
    membersWithoutEmail: totalMembers - membersWithEmail,
    totalVolunteers: volunteers.length,
    recentEvents,
  }
}
