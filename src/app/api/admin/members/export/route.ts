// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { requireOrgSession } from "@/lib/auth-guard"
import { csvLines, csvStart, exportFileName, memberCsvRow, membersCsvHeader, type MemberExportRow } from "@/lib/data-export"
import { orgTimeZone } from "@/lib/time-zone"
import { frenchEmailLog } from "@/lib/email-log-answer"
import { kindLabel } from "@/lib/outbox-view"
import { textForCode } from "@/lib/text-for-code"
import { reminderRuleHours } from "@/lib/reminder-rules"
// Reads the Organization row for its name and time zone, not a tenant-scoped model.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import { frenchMembersExport } from "@/lib/members-export-answer"

/** Members read, and written to the file, together (#1369). */
const BATCH = 200

/**
 * Every member of the organization as CSV (#384), inactive ones included.
 *
 * Read and sent a batch of members at a time (#1369): the members, their delivery outcomes, their
 * convention acceptances and their reminder history used to be loaded whole, then the whole file
 * built in memory, all of it growing with the organisation's history. The file is the same.
 */
export async function GET() {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard

  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true, timeZone: true } })
  const timeZone = orgTimeZone(org)

  /** The next members in the file's order, after `afterId`. The id settles the order of namesakes. */
  const readMembers = (afterId: string | null) => db.volunteer.findMany({
    select: {
      id: true, firstName: true, lastName: true, email: true, phone: true, tags: true, active: true, notes: true, birthDate: true,
      availabilityPeriods: true, availabilityNote: true, createdAt: true,
      _count: { select: { registrations: { where: { status: "active" } } } },
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
    take: BATCH,
    ...(afterId ? { cursor: { id: afterId }, skip: 1 } : {}),
  })
  type Member = Awaited<ReturnType<typeof readMembers>>[number]

  /** The lines of one batch of members, with what the export says about each of them. */
  const linesOf = async (members: Member[]): Promise<string> => {
    if (members.length === 0) return ""
    const ids = members.map((m) => m.id)
    // The member's own delivery outcomes (#598): this export is how an access request is answered
    // (content/guide/exporter-et-conserver-ses-donnees.md), so it carries the member's own data
    // — in French words and a normalized reason, never the raw SMTP reply or the address.
    const outcomes = await prisma.deliveryOutcome.findMany({
      where: { organizationId, volunteerId: { in: ids } },
      orderBy: { createdAt: "desc" },
      select: { volunteerId: true, kind: true, outcome: true, reason: true, createdAt: true },
    })
    const outcomesByVolunteer = new Map<string, typeof outcomes>()
    for (const o of outcomes) {
      if (!o.volunteerId) continue
      if (!outcomesByVolunteer.has(o.volunteerId)) outcomesByVolunteer.set(o.volunteerId, [])
      outcomesByVolunteer.get(o.volunteerId)!.push(o)
    }
    // Last time each member accepted the volunteer convention (#569), across every registration
    // they have (several possible per person); null for a member whose registrations were all
    // added by an admin by hand, or when the organisation asked for no convention (#1468).
    // Ordered newest first, so the first row kept per volunteer is the latest.
    const acceptances = await db.registration.findMany({
      where: { volunteerId: { in: ids }, charterAcceptedAt: { not: null } },
      orderBy: { charterAcceptedAt: "desc" },
      select: { volunteerId: true, charterAcceptedAt: true },
    })
    const latestCharterAcceptanceByVolunteer = new Map<string, Date>()
    for (const a of acceptances) {
      if (!latestCharterAcceptanceByVolunteer.has(a.volunteerId) && a.charterAcceptedAt) {
        latestCharterAcceptanceByVolunteer.set(a.volunteerId, a.charterAcceptedAt)
      }
    }
    // Custom reminder history (#1139): the occurrence rows identify the member's event, day, rule
    // and delivery state. This export is the documented access-request mechanism, so it carries
    // them; only the members of this batch are read.
    const reminders = await prisma.reminderOccurrence.findMany({
      // An archived rule is history: only its sent occurrences belong to the member's export,
      // never a cancelled or pending reminder of a rule that no longer exists.
      where: {
        volunteerId: { in: ids },
        OR: [{ rule: { archivedAt: null } }, { status: "sent" }],
      },
      orderBy: [{ dueAt: "desc" }, { localDay: "desc" }],
      select: {
        volunteerId: true, localDay: true, status: true, dueAt: true, sentAt: true,
        event: { select: { title: true } },
        rule: { select: { unit: true, value: true } },
      },
    })
    const remindersByVolunteer = new Map<string, typeof reminders>()
    for (const reminder of reminders) {
      if (!remindersByVolunteer.has(reminder.volunteerId)) remindersByVolunteer.set(reminder.volunteerId, [])
      remindersByVolunteer.get(reminder.volunteerId)!.push(reminder)
    }
    const rows: MemberExportRow[] = members.map(({ _count, id, ...m }) => ({
      ...m,
      registrationCount: _count.registrations,
      deliveryOutcomes: (outcomesByVolunteer.get(id) ?? []).map((o) => ({
        date: o.createdAt,
        kind: kindLabel(frenchEmailLog, o.kind),
        outcome: textForCode(frenchEmailLog, "outcomes", o.outcome) ?? o.outcome,
        reason: o.reason ? (textForCode(frenchEmailLog, "reasons", o.reason) ?? o.reason) : null,
      })),
      charterAcceptedAt: latestCharterAcceptanceByVolunteer.get(id) ?? null,
      reminderOccurrences: (remindersByVolunteer.get(id) ?? []).map((o) => ({
        eventTitle: o.event.title,
        localDay: o.localDay,
        status: o.status,
        dueAt: o.dueAt,
        sentAt: o.sentAt,
        ruleHours: reminderRuleHours(o.rule),
      })),
    }))
    return csvLines(rows.map((r) => memberCsvRow(frenchMembersExport, r, timeZone)))
  }

  // The first batch is read before answering: a failure there is still an error response, not a
  // file cut short. The following ones are read as the browser takes the file.
  let batch = await readMembers(null)
  let lines: string | null = csvStart(membersCsvHeader(frenchMembersExport)) + await linesOf(batch)
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (lines === null) {
          if (batch.length < BATCH) return controller.close()
          batch = await readMembers(batch[batch.length - 1].id)
          lines = await linesOf(batch)
        }
        if (lines) controller.enqueue(encoder.encode(lines))
        lines = null
        if (batch.length < BATCH) controller.close()
      } catch (error) {
        controller.error(error)
      }
    },
  })
  const now = new Date()
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(`${org?.name ?? "organisation"}-membres`, now, "csv")}"`,
      "Cache-Control": "no-store",
    },
  })
}
