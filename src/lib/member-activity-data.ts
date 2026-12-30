// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { volunteeringOnly } from "./event-kind"
import type { OrgScopedPrisma } from "./prisma-org"
import type { ActivitySources } from "./member-activity"
import { emailEqualsInsensitive } from "@/lib/email-lookup"

/**
 * The sources of a member's chronology (#488), all through the organisation-scoped client, so a
 * member of another organisation is simply not found. Sector leaders are matched by email, as
 * everywhere else (case-insensitive).
 */
export async function loadMemberActivity(db: OrgScopedPrisma, volunteerId: string): Promise<{ member: { id: string; firstName: string; lastName: string; email: string | null; active: boolean }; sources: ActivitySources } | null> {
  const member = await db.volunteer.findFirst({ where: { id: volunteerId }, select: { id: true, firstName: true, lastName: true, email: true, active: true } })
  if (!member) return null
  const event = { select: { id: true, title: true, kind: true } }
  // A member merge (#600) reassigns every row, so the usual `volunteerId: volunteerId` query
  // already covers everything moved in. The only thing it misses is history that stays keyed to
  // an absorbed record's own id on purpose (EventLog/OrgLog never rewrite history) — read that
  // in too, through the merge mapping, so the kept member's activity page shows the full story.
  const absorbed = await db.volunteer.findMany({ where: { mergedIntoId: volunteerId }, select: { id: true } })
  const volunteerIds = [volunteerId, ...absorbed.map((a) => a.id)]
  const [invites, shiftDeclines, registrations, leaders, orgLog] = await Promise.all([
    db.memberInvite.findMany({ where: { volunteerId }, select: { sentAt: true, usedAt: true, declinedAt: true, event } }),
    db.shiftDecline.findMany({
      where: { volunteerId },
      select: { declinedAt: true, shift: { select: { roleName: true, label: true, date: true, event } } },
    }),
    db.registration.findMany({ where: { volunteerId }, select: { createdAt: true, updatedAt: true, status: true, checkedInAt: true, attendanceStatus: true, attendanceAt: true, outsideVolunteering: true, shift: { select: { roleName: true, label: true, date: true } }, event } }),
    member.email
      ? db.sectorLeader.findMany({ where: { email: emailEqualsInsensitive(member.email) }, select: { createdAt: true, roleName: true, sector: { select: { name: true } }, event } })
      : Promise.resolve([]),
    db.orgLog.findMany({ where: { entityType: "Member", entityId: { in: volunteerIds } }, select: { createdAt: true, action: true, actorType: true, changes: true } }),
  ])
  return {
    member,
    sources: {
      invites,
      shiftDeclines: shiftDeclines.map((d) => ({ declinedAt: d.declinedAt, shift: d.shift, event: d.shift.event })),
      registrations: registrations.map((r) => ({ ...r, outsideVolunteering: volunteeringOnly(r.event, r.outsideVolunteering) })),
      leaders,
      orgLog,
    },
  }
}
