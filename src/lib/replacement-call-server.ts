// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { volunteeringOnly } from "./event-kind"
import { shiftStartsAt } from "@/lib/cancel-deadline"
import { hashCharterText } from "@/lib/charter-hash"
import { logEvent } from "@/lib/event-log"
import { deliverAfterResponse, enqueueNotifications } from "@/lib/notifications/outbox"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { prisma } from "@/lib/prisma"
import { BOOKED_STATUSES, OCCUPYING_STATUSES, isSignupContention, isUniqueViolation } from "@/lib/registration-capacity"
import { replacementPageState, type ReplacementDetails, type ReplacementPageState } from "@/lib/replacement-call"
import { leaveReplacementPool } from "@/lib/replacement-pool-server"
import { takeReplacementPlace, type ReplacementRefusal } from "@/lib/replacement-take-server"
import { buildSignupNotifications } from "@/lib/signup-notifications"
import { shiftHours } from "@/i18n/format"
import { dayLabel } from "@/lib/spoken-time"
import { orgTimeZone } from "@/lib/time-zone"
import { hashToken } from "@/lib/token-hash"
import { isTokenShaped } from "@/lib/token-path"
import { generateToken } from "@/lib/utils"
import { eventAsksConvention, resolveCharterText } from "@/lib/volunteer-charter"

/**
 * The link of a replacement call (#1927): reading it changes nothing (mail scanners open links),
 * the person's button takes the place or ends the calls. The link names one person and one shift;
 * it never shows who the person is nor opens their personal page, which travels by email.
 */

/** The link was withdrawn while the answer was on its way: what the transaction wrote is undone. */
class LinkWithdrawnError extends Error {}

/** Bounds the transaction, as the public sign-up does (#1838). */
const TAKE_TRANSACTION = { timeout: 15_000 } as const

function readLink(token: string) {
  if (!isTokenShaped(token)) return Promise.resolve(null)
  return prisma.replacementCallLink.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      eventId: true,
      shiftId: true,
      poolMember: { select: { volunteerId: true } },
      shift: { select: { label: true, roleName: true, date: true, startTime: true, endTime: true, status: true, capacity: true, requiresApproval: true, place: { select: { name: true } } } },
      event: {
        select: {
          organizationId: true, title: true, location: true, kind: true, publicStatus: true, replacementCallsEnabled: true,
          organization: { select: { name: true, timeZone: true, replyToEmail: true, volunteerConventionEnabled: true, volunteerCharter: true, hasOrgInsurance: true, ...ORG_LIFECYCLE_SELECT } },
        },
      },
    },
  })
}
type Link = NonNullable<Awaited<ReturnType<typeof readLink>>>

function conventionOf(link: Link): { text: string; hash: string } | null {
  const org = link.event.organization
  if (!eventAsksConvention(link.event, org)) return null
  const text = resolveCharterText(org.volunteerCharter, org.hasOrgInsurance)
  return { text, hash: hashCharterText(text) }
}

export type ReplacementCall = { organizationId: string | null; state: ReplacementPageState; details: ReplacementDetails | null; contact: string | null; organizationName: string | null }

/** What the page shows; `gone` for an unknown link. Reads only. */
export async function loadReplacementCall(token: string, now: Date): Promise<ReplacementCall> {
  const link = await readLink(token)
  if (!link) return { organizationId: null, state: "gone", details: null, contact: null, organizationName: null }
  const { event, shift, shiftId } = link
  const [mine, occupied, waiting] = await Promise.all([
    prisma.registration.findFirst({ where: { shiftId, volunteerId: link.poolMember.volunteerId, status: { in: [...BOOKED_STATUSES] } }, select: { status: true } }),
    prisma.registration.count({ where: { shiftId, status: { in: [...OCCUPYING_STATUSES] } } }),
    prisma.registration.count({ where: { shiftId, status: "waiting" } }),
  ])
  const state = replacementPageState({
    found: true,
    orgOpen: orgLinksOpen(event.organization),
    callable: event.publicStatus === "published" && volunteeringOnly(event, event.replacementCallsEnabled) && shift.status === "open" && shiftStartsAt(shift, orgTimeZone(event.organization)) > now,
    mine: mine?.status ?? null,
    free: occupied < shift.capacity && waiting === 0,
  })
  const shown = state !== "unavailable"
  return {
    organizationId: event.organizationId,
    state,
    organizationName: event.organization.name,
    contact: shown ? event.organization.replyToEmail : null,
    details: shown ? {
      eventTitle: event.title,
      poste: shift.label && shift.label !== shift.roleName ? `${shift.roleName} (${shift.label})` : shift.roleName,
      day: dayLabel(shift.date.toISOString().slice(0, 10)),
      hours: shiftHours(shift.startTime, shift.endTime),
      place: shift.place?.name ?? event.location,
      requiresApproval: shift.requiresApproval,
      convention: state === "open" ? conventionOf(link) : null,
    } : null,
  }
}

export type AcceptOutcome = { ok: true; status: "active" | "requested" } | { ok: false; reason: ReplacementRefusal | "busy" }

/**
 * The person takes the place. `conventionHash` names the convention's text they accepted: one
 * changed since is refused, never recorded as accepted. The registration and its emails commit together.
 */
export async function acceptReplacementCall(input: { token: string; conventionHash: string | null; now: Date }): Promise<AcceptOutcome> {
  const link = await readLink(input.token)
  if (!link || !orgLinksOpen(link.event.organization)) return { ok: false, reason: "not_in_pool" }
  const { eventId, shiftId } = link
  const { volunteerId } = link.poolMember
  const organizationId = link.event.organizationId
  const convention = conventionOf(link)
  if (convention && input.conventionHash !== convention.hash) return { ok: false, reason: "convention" }
  if (convention) {
    // The text, kept once, outside the shift's lock (AUTHZ-04), as the sign-up does (#569).
    try {
      await prisma.charterVersion.upsert({ where: { organizationId_hash: { organizationId, hash: convention.hash } }, create: { organizationId, hash: convention.hash, text: convention.text }, update: {} })
    } catch (e) {
      if (!isUniqueViolation(e)) throw e
    }
  }
  const editToken = generateToken()
  let outboxIds: string[] = []
  let taken
  try {
    taken = await prisma.$transaction(async (tx) => {
      const result = await takeReplacementPlace(tx, { eventId, shiftId, volunteerId, token: editToken, charter: convention ? { hash: convention.hash, at: input.now } : null })
      if (!result.ok) return result
      // This very link, locked and read last: one withdrawn meanwhile (calls stopped then accepted
      // again, links regenerated) never acts on the agreement that followed.
      const [live] = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "ReplacementCallLink" WHERE "id" = ${link.id} FOR SHARE`
      if (!live) throw new LinkWithdrawnError()
      if (!result.created) return result
      const [event, shift, volunteer] = await Promise.all([
        tx.event.findUniqueOrThrow({ where: { id: eventId }, include: { organization: { select: { name: true, slug: true } } } }),
        tx.shift.findUniqueOrThrow({ where: { id: shiftId } }),
        tx.volunteer.findUniqueOrThrow({ where: { id: volunteerId }, select: { id: true, email: true, firstName: true, lastName: true } }),
      ])
      const payloads = await buildSignupNotifications({
        event, shifts: [shift], volunteer: { ...volunteer, email: volunteer.email ?? "" },
        registrations: [{ id: result.registrationId, shiftId, status: result.status, waitingPosition: null }],
        tokens: new Map([[shiftId, editToken]]),
      })
      outboxIds = await enqueueNotifications(payloads, tx)
      return result
    }, TAKE_TRANSACTION)
  } catch (e) {
    if (e instanceof LinkWithdrawnError) return { ok: false, reason: "not_in_pool" }
    if (isSignupContention(e) || isUniqueViolation(e)) return { ok: false, reason: "busy" }
    throw e
  }
  if (!taken.ok) return taken
  if (taken.created) {
    const status = taken.status
    await logEvent({
      eventId,
      actor: { type: "volunteer", id: volunteerId },
      action: status === "requested" ? "registration.requested" : "registration.created",
      entityType: "Registration",
      entityId: taken.registrationId,
      changes: { shiftId: { from: null, to: shiftId }, source: { from: null, to: "replacement_call" } },
    })
    deliverAfterResponse(outboxIds)
  }
  return { ok: true, status: taken.status }
}

/** « Ne plus m'appeler » from a call: ends the agreement this link came from, and every link with it. False when the link no longer counts. */
export async function stopReplacementCalls(token: string): Promise<boolean> {
  const link = await readLink(token)
  if (!link) return false
  return leaveReplacementPool({ eventId: link.eventId, volunteerId: link.poolMember.volunteerId, callId: link.id })
}
