// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { leaderPageHeading } from "@/lib/leader-answer"
import { frenchAnswers } from "@/i18n/answers"
import { eventKindOf } from "@/lib/event-kind"
import { NextResponse } from "next/server"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { contactPhone, contactPhoneLines } from "@/lib/contact-phone"
import { linkToken } from "@/lib/token-vault"
import { shiftStaffingState } from "@/lib/staffing"
import { leaderScopeOf, scopeRoleNames, LEADER_READ_ROUTE, LEADER_READS_PER_HOUR } from "@/lib/leader-scope"
import { loadPosteSectors } from "@/lib/leader-scope-data"
import { sectorsAdopted } from "@/lib/sectors"
import { pagesForPostes } from "@/lib/event-page-postes"
import { orgBaseUrl } from "@/lib/urls"

const list = frenchAnswers("registrationList")

const say = frenchAnswers("volunteerAnswers")

// Read-only roster for a leader (#186): who's signed up on the postes of their scope, one poste or
// one sector (#1169). No mutation here: read-only on purpose, see prisma/schema.prisma's SectorLeader doc.
// The scope is resolved first, at each request (src/lib/leader-scope.ts), and every query below is
// limited to its postes: counts and totals never include another poste (B05), a poste moved out of
// the sector is gone on the next request (B02). Never internal notes nor question answers.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const rl = await rateLimit(getClientIp(req), LEADER_READ_ROUTE, LEADER_READS_PER_HOUR, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse()

  const { token } = await params

  const leader = await prisma.sectorLeader.findUnique({
    where: linkToken.where(token),
    include: { event: { select: { id: true, title: true, slug: true, kind: true, publicStatus: true, sectorsEnabled: true, sectorsAdoptedAt: true, organization: { select: { ...ORG_LIFECYCLE_SELECT, slug: true } } } } },
  })
  if (!leader) return notFoundResponse(say("linkNotFound"))
  // No roster at all while the organisation is deactivated or suspended.
  if (!orgLinksOpen(leader.event.organization)) return orgUnavailableResponse()

  const scope = leaderScopeOf(leader)
  if (!scope) return notFoundResponse(say("linkNotFound"))

  let scopeName: string
  let roles: string[]
  if (scope.kind === "poste") {
    scopeName = scope.roleName
    roles = [scope.roleName]
  } else {
    // The leader's sector, of this event only.
    const sector = await prisma.sector.findFirst({ where: { id: scope.sectorId, eventId: leader.eventId }, select: { name: true } })
    if (!sector) return notFoundResponse(say("linkNotFound"))
    scopeName = sector.name
    roles = scopeRoleNames(leader, await loadPosteSectors(prisma, leader.eventId))
  }
  const roleWhere = scope.kind === "poste" ? scope.roleName : { in: roles }

  // Information pages attached to a poste of the scope (#1324), for the leader to read and pass on.
  // Only for a published event: the page opens on its public URL.
  const readBefore = roles.length === 0 || leader.event.publicStatus !== "published" ? [] : await prisma.eventPage.findMany({
    where: { eventId: leader.eventId, roleNames: { hasSome: roles } },
    select: { slug: true, title: true, roleNames: true, displayOrder: true },
    orderBy: { displayOrder: "asc" },
  })

  const [registrations, minShifts] = roles.length === 0 ? [[], []] : await Promise.all([
    prisma.registration.findMany({
      where: {
        eventId: leader.eventId,
        status: { in: ["active", "waiting"] },
        shift: { roleName: roleWhere },
      },
      include: { volunteer: true, shift: true },
      orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }],
    }),
    // Shifts of the scope that have a minimum of people (#949), with their state, so the leader sees
    // which ones can't run yet, including those nobody has signed up for. None without a minimum.
    prisma.shift.findMany({
      where: { eventId: leader.eventId, roleName: roleWhere, status: { not: "cancelled" }, minVolunteers: { not: null } },
      select: {
        id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true, minVolunteers: true,
        registrations: { where: { status: { in: ["active", "requested"] } }, select: { status: true } },
      },
      orderBy: [{ date: "asc" }, { startTime: "asc" }],
    }),
  ])

  return NextResponse.json({
    event: { title: leader.event.title, slug: leader.event.slug },
    scope: { kind: scope.kind, name: scopeName },
    heading: leaderPageHeading(scopeName, scope.kind, sectorsAdopted(leader.event), eventKindOf(leader.event.kind)),
    // The scope's name, kept for a page loaded before #1169.
    roleName: scopeName,
    postes: roles,
    leaderName: leader.name,
    // Title and URL only, never the attachment: the same sentence as on a volunteer's page.
    readBefore: pagesForPostes(readBefore, roles).map((p) => ({ title: p.title, url: `${orgBaseUrl(leader.event.organization.slug)}/${leader.event.slug}/${p.slug}` })),
    registrations: registrations.map((r) => ({
      id: r.id,
      status: r.status,
      comment: r.comment,
      volunteer: {
        firstName: r.volunteer.firstName,
        lastName: r.volunteer.lastName,
        email: r.volunteer.email,
        phone: contactPhone(r) ?? "",
        // The same numbers with where each comes from: a number typed on the public form proves
        // nothing about the person, and the page says so. `phone` stays for a page loaded earlier.
        phones: contactPhoneLines(r).map((l) => ({ phone: l.phone, note: l.note && list(`phoneNotes.${l.note}`) })),
      },
      shift: {
        roleName: r.shift.roleName,
        label: r.shift.label,
        date: r.shift.date,
        startTime: r.shift.startTime,
        endTime: r.shift.endTime,
      },
    })),
    staffing: minShifts.map((s) => {
      const active = s.registrations.filter((r) => r.status === "active").length
      const requested = s.registrations.length - active
      return {
        roleName: s.roleName, label: s.label, date: s.date, startTime: s.startTime, endTime: s.endTime,
        capacity: s.capacity, minVolunteers: s.minVolunteers, active,
        state: shiftStaffingState({ capacity: s.capacity, minVolunteers: s.minVolunteers, active, requested }),
      }
    }),
  })
}
