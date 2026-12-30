// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { OrgScopedPrisma } from "./prisma-org"
import { memberListHours, volunteerHourEntries, type HourRegistration } from "./volunteer-hours"

/**
 * The hour columns of the members list (« Heures prévues », « Heures attestées », « Dernière
 * participation »), for every member of an organisation (#1369).
 *
 * The page used to load every member with all their registrations of every past event in one
 * read: measured at 36 MB for 10,000 registrations, 145 MB for 100,000 and 839 MB for 500,000,
 * against a pod limited to 1 GiB. The figures are per member, so the registrations are read a
 * batch of members at a time and only the totals are kept: the memory follows the batch, not the
 * organisation's whole history. Each member's figures come from the same functions as before
 * (volunteerHourEntries, memberListHours): parallel shifts counted once, time zone, past shifts
 * for the last participation.
 */
export type MemberListHours = ReturnType<typeof memberListHours>

/** Members whose registrations are read together. */
export const MEMBER_HOURS_BATCH = 200

type MemberRegistration = HourRegistration & { volunteerId: string }

/** The figures of `volunteerIds`, read `batchSize` members at a time through `read`. A member without any registration that counts gets the empty figures. */
export async function memberListHoursInBatches(
  volunteerIds: string[],
  read: (ids: string[]) => Promise<MemberRegistration[]>,
  timeZone: string,
  today: string,
  batchSize: number = MEMBER_HOURS_BATCH,
): Promise<Map<string, MemberListHours>> {
  const result = new Map<string, MemberListHours>()
  for (let from = 0; from < volunteerIds.length; from += batchSize) {
    const ids = volunteerIds.slice(from, from + batchSize)
    const byMember = new Map<string, MemberRegistration[]>(ids.map((id) => [id, []]))
    for (const registration of await read(ids)) byMember.get(registration.volunteerId)?.push(registration)
    for (const [id, registrations] of byMember) result.set(id, memberListHours(volunteerHourEntries(registrations, timeZone), today))
  }
  return result
}

/**
 * From the database: active registrations only, on any shift (a cancelled shift is left out by
 * volunteerHourEntries, same rule as the certificate, #556), across every event the member has a
 * registration on. Read through the member, as the page always did, so the scope is the same:
 * the member belongs to the organisation `db` is scoped to.
 */
export function loadMemberListHours(db: OrgScopedPrisma, volunteerIds: string[], timeZone: string, today: string): Promise<Map<string, MemberListHours>> {
  return memberListHoursInBatches(volunteerIds, async (ids) => {
    const members = await db.volunteer.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        registrations: {
          where: { status: "active" },
          select: {
            id: true, status: true, checkedInAt: true, attendanceStatus: true, outsideVolunteering: true,
            shift: { select: { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, status: true } },
            event: { select: { id: true, title: true, kind: true } },
          },
        },
      },
    })
    return members.flatMap((m) => m.registrations.map((r) => ({ ...r, volunteerId: m.id })))
  }, timeZone, today)
}
