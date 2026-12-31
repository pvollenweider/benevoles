// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { notFoundResponse, tooManyRequestsResponse, validationError } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { adminActor, logEvent } from "@/lib/event-log"
import { deliverAfterResponse, enqueueBatch } from "@/lib/notifications/outbox"
import { render } from "@/lib/notifications/templates"
import type { ReplacementCallEmailData } from "@/lib/notifications/templates/replacement-call"
import type { NotificationPayload } from "@/lib/notifications/types"
import { frenchFinder } from "@/lib/open-shifts-answer"
import { OPEN_SHIFTS_NOTE_MAX, shiftDay, shiftHours, shiftName } from "@/lib/open-shifts"
import { loadOpenShiftsContext } from "@/lib/open-shifts-data"
import { rateLimit } from "@/lib/rate-limit"
import { OCCUPYING_STATUSES } from "@/lib/registration-capacity"
import { REPLACEMENT_CALL_SUBJECT } from "@/lib/replacement-send"
import { loadReplacementAudiences } from "@/lib/replacement-send-server"
import { MESSAGE_RATE_LIMIT } from "@/lib/targeted-message"
import { orgTimeZone } from "@/lib/time-zone"
import { hashToken } from "@/lib/token-hash"
import { apexBaseUrl } from "@/lib/urls"
import { generateToken } from "@/lib/utils"

const bodySchema = z.object({
  shiftId: z.string().min(1),
  note: z.string().trim().max(OPEN_SHIFTS_NOTE_MAX).optional(),
  /** Preview only, nothing sent or created. */
  dryRun: z.boolean().optional(),
})

const conflict = (error: string) => NextResponse.json({ error }, { status: 409 })

/**
 * POST /api/admin/events/[id]/replacement-call (#1927): one free place, to everyone who ticked « Je
 * peux dépanner » and could take it. The organiser names the shift, never the people: they are
 * worked out here, with the page's own rules. Each person gets one email with a link of their own;
 * the links, the history row and the emails commit together.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard
  const { id } = await params
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })
  const { shiftId, note, dryRun } = parsed.data

  const ctx = await loadOpenShiftsContext(db, id)
  if (!ctx) return notFoundResponse("Événement non trouvé")
  const { event } = ctx
  if (!event.replacementCallsEnabled) return conflict("Les appels aux remplaçants ne sont pas activés pour cet événement.")
  if (event.publicStatus !== "published") return conflict("L'événement n'est pas publié : personne ne pourrait prendre la place.")
  const [target] = await loadReplacementAudiences(db, ctx, shiftId)
  const shift = target?.shift
  const full = shift && await db.shift.findFirst({ where: { id: shiftId, eventId: id }, select: { capacity: true, date: true, startTime: true, requiresApproval: true, place: { select: { name: true } }, _count: { select: { registrations: { where: { status: { in: [...OCCUPYING_STATUSES] } } } } } } })
  if (!shift || !full) return conflict("Ce créneau est complet ou fermé depuis l'ouverture de la page. Rechargez-la.")
  if (shiftStartsAt(full, orgTimeZone(event.organization)) <= new Date()) return conflict("Ce créneau a déjà commencé.")
  if (target.waitlist) return conflict("Des personnes sont en liste d'attente sur ce créneau : la place leur revient d'abord.")
  if (full._count.registrations >= full.capacity) return conflict("Les places restantes de ce créneau sont retenues par une demande ou une proposition en cours.")

  const { recipients } = target.audience
  if (recipients.length === 0) return conflict("Personne ne peut recevoir cet appel pour l'instant.")

  const payloadFor = (m: { id: string; firstName: string }, token: string, batchId: string): NotificationPayload => ({
    kind: "replacement_call",
    dedupeKey: `replacement-call:${batchId}:${m.id}`,
    recipient: { email: ctx.emails.get(m.id) ?? "", name: m.firstName },
    volunteerId: m.id,
    organizationId,
    data: {
      volunteerName: m.firstName,
      organizationName: event.organization.name,
      eventTitle: event.title,
      note: note || null,
      shift: { id: shift.id, roleName: shift.roleName, label: shift.label, date: shift.date, startTime: shift.startTime, endTime: shift.endTime },
      place: full.place?.name ?? event.location,
      requiresApproval: full.requiresApproval,
      placesFree: full.capacity - full._count.registrations,
      callUrl: `${apexBaseUrl()}/remplacement/${encodeURIComponent(token)}`,
      callToken: token,
    } satisfies ReplacementCallEmailData,
  })

  if (dryRun) {
    const preview = render(payloadFor(recipients[0], "apercu", "preview"))
    return NextResponse.json({ recipients: recipients.length, previewName: recipients[0].firstName, preview: { subject: preview.subject, html: preview.html } })
  }

  // Shared with the targeted messages (#396): one budget per organization and hour.
  const rl = await rateLimit(`org:${organizationId}`, "targeted-message", MESSAGE_RATE_LIMIT, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse("Trop de messages envoyés cette heure. Réessayez plus tard.")

  const batchId = crypto.randomUUID()
  const name = `${shiftName(shift)}, ${shiftDay(shift.date, "short")}, ${shiftHours(frenchFinder, shift)}`
  const audienceLabel = `les personnes qui peuvent dépanner (${name})`
  const sent = await db.$transaction(async (tx) => {
    // The agreements as they are now, held until the links hang on them: one taken back meanwhile gets nothing.
    const agreed = await tx.$queryRaw<{ id: string; volunteerId: string }[]>`SELECT "id", "volunteerId" FROM "ReplacementPoolMember" WHERE "eventId" = ${id} AND "volunteerId" = ANY(${recipients.map((m) => m.id)}) ORDER BY "id" FOR SHARE`
    const memberOf = new Map(agreed.map((a) => [a.volunteerId, a.id]))
    const targets = recipients.flatMap((m) => (memberOf.has(m.id) ? [{ m, poolMemberId: memberOf.get(m.id)!, token: generateToken() }] : []))
    if (targets.length === 0) return null
    await tx.replacementCallLink.createMany({ data: targets.map((t) => ({ eventId: id, shiftId, poolMemberId: t.poolMemberId, tokenHash: hashToken(t.token) })) })
    const row = await tx.targetedMessage.create({
      data: {
        organizationId,
        eventId: id,
        authorId: guard.session.user?.id ?? null,
        authorName: guard.session.user?.name || guard.session.user?.email || "Organisateur",
        subject: REPLACEMENT_CALL_SUBJECT,
        message: note ? `${note}\n\nCréneau proposé : ${name}` : `Créneau proposé : ${name}`,
        audienceLabel,
        recipientCount: targets.length,
      },
      select: { id: true },
    })
    const outboxIds = await enqueueBatch(targets.map((t) => payloadFor(t.m, t.token, batchId)), tx, { organizationId, targetedMessageId: row.id, batch: { kind: "replacement_call", eventId: id, actorId: guard.session.user?.id ?? null } })
    return { count: targets.length, outboxIds }
  })
  if (!sent) return conflict("Personne ne peut recevoir cet appel pour l'instant.")
  deliverAfterResponse(sent.outboxIds)

  await logEvent({
    eventId: id,
    actor: adminActor(guard.session),
    action: "message.sent",
    entityType: "Event",
    entityId: id,
    changes: {
      audience: { from: null, to: audienceLabel },
      recipients: { from: null, to: sent.count },
      subject: { from: null, to: REPLACEMENT_CALL_SUBJECT },
    },
  })
  return NextResponse.json({ sent: sent.count })
}
