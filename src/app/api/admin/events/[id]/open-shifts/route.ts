// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DEFAULT_LOCALE } from "@/i18n/locales"
import { inLanguage } from "@/i18n/language-scope"
import { previewLanguage } from "@/lib/recipient-language"
import { after, NextResponse } from "next/server"
import { randomBytes } from "crypto"
import { z } from "zod"
import { serverTexts } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { validationError, notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { rateLimit } from "@/lib/rate-limit"
import { linkToken, registrationToken } from "@/lib/token-vault"
import { render } from "@/lib/notifications/templates"
import { deliverAfterResponse, enqueueBatch } from "@/lib/notifications/outbox"
import type { NotificationPayload } from "@/lib/notifications/types"
import type { OpenShiftsEmailData } from "@/lib/notifications/templates/open-shifts"
import { adminActor, logEvent } from "@/lib/event-log"
import { eventPublicUrl, orgBaseUrl } from "@/lib/urls"
import { acceptsRegistrations } from "@/lib/registration-window"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { MESSAGE_RATE_LIMIT } from "@/lib/targeted-message"
import { openShiftsHistory, openShiftsPush } from "@/lib/open-shifts-answer"
import { loadOpenShiftsContext } from "@/lib/open-shifts-data"
import { localDay } from "@/lib/day-of"
import { orgTimeZone } from "@/lib/time-zone"
import { pushDeviceCount, sendTargetedPush } from "@/lib/push"
import { shiftDeclinePagePath } from "@/lib/shift-declines"
import {
  findCandidates, openShiftsPushTtlSeconds, registeredOnLocalDay, selectedRecipients, shiftName,
  OPEN_SHIFTS_MAX_RECIPIENTS, OPEN_SHIFTS_MAX_SHIFTS, OPEN_SHIFTS_NOTE_MAX,
} from "@/lib/open-shifts"

const common = serverTexts("commonAnswers")
const say = serverTexts("messageAnswers")

const bodySchema = z.object({
  shiftIds: z.array(z.string().min(1)).min(1, { error: () => say("openShifts.shift") }).max(OPEN_SHIFTS_MAX_SHIFTS),
  volunteerIds: z.array(z.string().min(1)).min(1, { error: () => say("openShifts.person") }).max(OPEN_SHIFTS_MAX_RECIPIENTS, { error: () => say("openShifts.max", { max: OPEN_SHIFTS_MAX_RECIPIENTS }) }),
  note: z.string().trim().max(OPEN_SHIFTS_NOTE_MAX).optional(),
  /** Members who answered « pas disponible » (#558) were shown on request. */
  includeDeclined: z.boolean().optional(),
  /** Only members with an active registration on a shift overlapping today (#1304). */
  registeredToday: z.boolean().optional(),
  /** Also a push notification to the recipients' subscribed devices (#1304). */
  push: z.boolean().optional(),
  /** Preview only, nothing sent or created. */
  dryRun: z.boolean().optional(),
})

const linkWithToken = (base: string, token: string, extra?: Record<string, string>) => {
  const url = new URL(base)
  url.searchParams.set("token", token)
  for (const [k, v] of Object.entries(extra ?? {})) url.searchParams.set(k, v)
  return url.toString()
}

/**
 * POST /api/admin/events/[id]/open-shifts (#566): the underfilled shifts the organizer picked, to
 * the members they ticked by hand. The members are recomputed here with the same rules as the page
 * (inactive, without email, declined, already on the shifts, overlaps, reserved roles); someone who
 * can't be written to any more is skipped, never added. One email per person through the outbox,
 * with their invitation link (created when missing, one per member and event) or the event page,
 * recorded in the history like a targeted message and rate-limited with them.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard
  const { id } = await params

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return validationError(parsed.error, { useIssueMessage: true })
  const { shiftIds, volunteerIds, note, includeDeclined, registeredToday, push, dryRun } = parsed.data

  const ctx = await loadOpenShiftsContext(db, id)
  if (!ctx) return notFoundResponse(common("eventNotFound"))
  const { event } = ctx

  if (!acceptsRegistrations(event)) {
    return NextResponse.json({ error: say("openShifts.closed") }, { status: 409 })
  }

  // Still underfilled now: a shift filled since the page was opened is no longer proposed.
  const wanted = new Set(shiftIds)
  const shifts = ctx.openShifts.filter((s) => wanted.has(s.id))
  const noLongerOpen = shiftIds.length - shifts.length
  if (shifts.length === 0) {
    return NextResponse.json({ error: say("openShifts.full") }, { status: 409 })
  }

  const timeZone = orgTimeZone(event.organization)
  const today = localDay(new Date(), timeZone)
  // « Inscrits aujourd'hui » (#1304), recomputed here at send time: a member the page listed who is
  // no longer registered today is simply skipped, like every other candidate exclusion.
  const todayIds = registeredToday ? registeredOnLocalDay(ctx.registrations, ctx.eventShifts, today, timeZone) : null
  const members = todayIds ? ctx.members.filter((m) => todayIds.has(m.id)) : ctx.members
  const { candidates } = findCandidates({
    shifts, eventShifts: ctx.eventShifts, members, registrations: ctx.registrations, invites: ctx.invites, declines: ctx.declines, absences: ctx.absences, includeDeclined,
    eventOverlapsAllowed: event.overlapsAllowed,
  })
  const recipients = selectedRecipients(candidates, volunteerIds)
  const skipped = new Set(volunteerIds).size - recipients.length
  if (recipients.length === 0) return NextResponse.json({ error: say("openShifts.nobody") }, { status: 400 })

  const publicUrl = eventPublicUrl(event.organization.slug, event.slug)
  const orgBase = orgBaseUrl(event.organization.slug)
  const { audienceLabel } = openShiftsHistory(shifts, note)
  // Kept in the history and in the event's log: always in French.
  const history = inLanguage(DEFAULT_LOCALE, () => openShiftsHistory(shifts, note))
  const byId = new Map(shifts.map((s) => [s.id, s]))

  type Target = { volunteerId: string; firstName: string; email: string; offer: typeof shifts; link: "invitation" | "new_invitation" | "event" }
  const targets: Target[] = recipients.map((c) => ({
    volunteerId: c.member.id,
    firstName: c.member.firstName,
    email: ctx.emails.get(c.member.id) ?? "",
    offer: c.offer.map((sid) => byId.get(sid)!),
    link: c.link,
  }))

  const payloadFor = (t: Target, batchId: string, links: { signupUrl: string; declineUrl?: string; editToken?: string; shiftDeclineUrls?: Record<string, string> }): NotificationPayload => ({
    kind: "open_shifts",
    dedupeKey: `open-shifts:${batchId}:${t.volunteerId}`,
    recipient: { email: t.email, name: t.firstName },
    volunteerId: t.volunteerId,
    organizationId: event.organizationId,
    eventKind: event.kind,
    data: {
      volunteerName: t.firstName,
      organizationName: event.organization.name,
      eventTitle: event.title,
      note: note || null,
      shifts: t.offer,
      orgSlug: event.organization.slug,
      ...links,
    } satisfies OpenShiftsEmailData,
  })

  if (dryRun) {
    const first = targets[0]
    const sampleSecret = first.link === "event" ? "registration" as const : "invitation" as const
    const sample = {
      ...(first.link === "event"
        ? { signupUrl: publicUrl, editToken: "apercu" }
        : { signupUrl: linkWithToken(publicUrl, "apercu"), declineUrl: linkWithToken(publicUrl, "apercu", { decline: "1" }) }),
      shiftDeclineUrls: Object.fromEntries(first.offer.map((s) => [s.id, `${orgBaseUrl(event.organization.slug)}${shiftDeclinePagePath(sampleSecret, "apercu", s.id)}`])),
    }
    const email = payloadFor(first, "preview", sample)
    const preview = render({ ...email, locale: await previewLanguage(email) })
    return NextResponse.json({
      recipients: targets.length,
      skipped,
      noLongerOpen,
      newInvitations: targets.filter((t) => t.link === "new_invitation").length,
      audience: audienceLabel,
      previewName: first.firstName,
      preview: { subject: preview.subject, html: preview.html },
      // Devices of these recipients, shown before sending whatever the option (#1304).
      pushDevices: await pushDeviceCount(targets.map((t) => t.volunteerId)),
    })
  }

  // Shared with the targeted messages (#396): one budget per organization and hour.
  const rl = await rateLimit(`org:${organizationId}`, "targeted-message", MESSAGE_RATE_LIMIT, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse(say("tooManySent"))

  // Personal page of members already registered without an invitation.
  const editTokens = new Map<string, string>()
  const registeredIds = targets.filter((t) => t.link === "event").map((t) => t.volunteerId)
  if (registeredIds.length > 0) {
    const regs = await db.registration.findMany({
      // Any live registration carries a working personal link (a request included): the answer's
      // page needs one, and so does « Voir mes inscriptions ».
      where: { eventId: id, volunteerId: { in: registeredIds }, status: { in: [...LIVE_STATUSES] } },
      orderBy: { createdAt: "asc" },
      select: { volunteerId: true, ...registrationToken.select },
    })
    for (const r of regs) if (!editTokens.has(r.volunteerId)) editTokens.set(r.volunteerId, registrationToken.reveal(r))
  }

  const batchId = crypto.randomUUID()
  const createdInvites: { id: string; volunteerId: string }[] = []
  // The push only complements the email (#1304): per recipient, their own link and the TTL of
  // their offered shifts, sent after the response.
  const pushDevices = push ? await pushDeviceCount(targets.map((t) => t.volunteerId)) : 0
  let pushTargets: { volunteerId: string; url: string; ttlSeconds: number; title: string; body: string }[] = []
  let historyId: string | null = null
  const sentAt = new Date()
  // The invitations, the history row (#467) and the emails commit together.
  const outboxIds = await db.$transaction(async (tx) => {
    const toInvite = targets.filter((t) => t.link === "new_invitation").map((t) => t.volunteerId)
    if (toInvite.length > 0) {
      // Clear tokens never stored (#290); skipDuplicates: an invitation created meanwhile is kept.
      const created = await tx.memberInvite.createManyAndReturn({
        data: toInvite.map((volunteerId) => ({ eventId: id, volunteerId, ...linkToken.data(randomBytes(24).toString("hex")) })),
        skipDuplicates: true,
        select: { id: true, volunteerId: true },
      })
      createdInvites.push(...created)
    }
    const inviteIds = targets.filter((t) => t.link !== "event").map((t) => t.volunteerId)
    const invites = inviteIds.length > 0
      ? await tx.memberInvite.findMany({ where: { eventId: id, volunteerId: { in: inviteIds } }, select: { volunteerId: true, ...linkToken.select } })
      : []
    const inviteTokens = new Map(invites.map((i) => [i.volunteerId, linkToken.reveal(i)]))

    const row = await tx.targetedMessage.create({
      data: {
        organizationId,
        eventId: id,
        authorId: guard.session.user?.id ?? null,
        authorName: guard.session.user?.name || guard.session.user?.email || "Organisateur",
        subject: history.subject,
        message: history.message,
        audienceLabel: history.audienceLabel,
        recipientCount: targets.length,
        pushRequested: !!push,
        pushDevices,
      },
      select: { id: true },
    })
    historyId = row.id
    const payloads = targets.map((t) => {
      const token = inviteTokens.get(t.volunteerId)
      const personal = t.link === "event" || !token
      const pageToken = personal ? editTokens.get(t.volunteerId) : token
      const shiftDeclineUrls = pageToken
        ? Object.fromEntries(t.offer.map((s) => [s.id, `${orgBase}${shiftDeclinePagePath(personal ? "registration" : "invitation", pageToken, s.id)}`]))
        : undefined
      const links = personal
        ? { signupUrl: publicUrl, editToken: editTokens.get(t.volunteerId), shiftDeclineUrls }
        : { signupUrl: linkWithToken(publicUrl, token), declineUrl: linkWithToken(publicUrl, token, { decline: "1" }), shiftDeclineUrls }
      return payloadFor(t, batchId, links)
    })
    pushTargets = targets.map((t) => {
      const token = inviteTokens.get(t.volunteerId)
      const personal = t.link === "event" || !token
      const editToken = editTokens.get(t.volunteerId)
      return {
        volunteerId: t.volunteerId,
        url: personal && editToken ? `/my/${editToken}` : personal ? publicUrl : linkWithToken(publicUrl, token),
        ttlSeconds: openShiftsPushTtlSeconds(t.offer, sentAt, timeZone),
        ...openShiftsPush(t.offer, event.title),
      }
    })
    return enqueueBatch(payloads, tx, { organizationId, targetedMessageId: row.id, batch: { kind: "open_shifts", eventId: id, actorId: guard.session.user?.id ?? null } })
  })
  deliverAfterResponse(outboxIds)
  if (push && historyId && pushDevices > 0) {
    const messageId = historyId
    after(() => sendTargetedPush(messageId, pushTargets, { ...openShiftsPush(shifts, event.title), tag: `open-shifts-${batchId}` }).then(() => undefined))
  }

  for (const invite of createdInvites) {
    await logEvent({ eventId: id, actor: adminActor(guard.session), action: "memberinvite.sent", entityType: "MemberInvite", entityId: invite.id })
  }
  await logEvent({
    eventId: id,
    actor: adminActor(guard.session),
    action: "message.sent",
    entityType: "Event",
    entityId: id,
    changes: {
      audience: { from: null, to: `${history.audienceLabel} (${shifts.map(shiftName).join(", ")})` },
      recipients: { from: null, to: targets.length },
      subject: { from: null, to: history.subject },
    },
  })

  return NextResponse.json({
    sent: targets.length,
    skipped,
    noLongerOpen,
    newInvitations: createdInvites.length,
    audience: audienceLabel,
    pushRequested: !!push,
    pushDevices,
  })
}

/**
 * GET /api/admin/events/[id]/open-shifts?shift=<id> (#1304): the same « Chercher des bénévoles »
 * data as its page, for one shift created from the day-of board. Read only, org-scoped, never
 * cached. The audience and the exclusions stay the page's and the send's own rules.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard
  const { id } = await params
  const shiftId = new URL(req.url).searchParams.get("shift")?.trim()
  if (!shiftId) return NextResponse.json({ error: say("openShifts.missing") }, { status: 400 })

  const ctx = await loadOpenShiftsContext(db, id)
  if (!ctx) return notFoundResponse(common("eventNotFound"))
  const shift = ctx.openShifts.find((s) => s.id === shiftId)
  if (!shift) {
    return notFoundResponse(say("openShifts.gone"))
  }
  return NextResponse.json({
    shift,
    shifts: [shift],
    eventShifts: ctx.eventShifts,
    members: ctx.members,
    registrations: ctx.registrations,
    invites: ctx.invites,
    declines: ctx.declines,
    absences: ctx.absences,
    tags: ctx.tags,
  }, { headers: { "Cache-Control": "no-store" } })
}
