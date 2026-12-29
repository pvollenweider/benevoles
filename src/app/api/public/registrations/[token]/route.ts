// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { registrantWordOf } from "@/lib/registrant-word"
import { NextResponse } from "next/server"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { blocksWorkload, workloadModeOf, workloadNotices, type WorkloadMode } from "@/lib/workload-view"
import { orgTimeZone } from "@/lib/time-zone"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { eventPublicUrl, orgBaseUrl } from "@/lib/urls"
import { signUpUrl, volunteerGroupCode } from "@/lib/personal-page-links"
import { keptAnswerRows, myAnswerRows, myAnswersQuery } from "@/lib/my-answers"
import { splitByScope } from "@/lib/question-scope"
import { answersEditState } from "@/lib/answer-changes"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { contactPhone } from "@/lib/contact-phone"
import { registrationToken } from "@/lib/token-vault"
import { calendarFeedKeyFromEnv, calendarFeedToken, calendarFeedUrls } from "@/lib/calendar-feed"
import { pickShiftInfo, withDayContact, withSectorLeaders } from "@/lib/shift-info"
import { pagesForPostes } from "@/lib/event-page-postes"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { WITHDRAWABLE_STATUSES, planVolunteerWithdraw } from "@/lib/volunteer-withdraw"
import { withdrawRequestSchema } from "@/lib/volunteer-withdraw-schema"
import { withdrawRegistration } from "@/lib/volunteer-withdraw-server"
import { selfCancelState } from "@/lib/cancel-deadline"
import { readWorkloadPerson, withPlaceNames } from "@/lib/workload-guard"
import { confirmationHtml } from "@/lib/confirmation-html"
import { absenceRanges } from "@/lib/volunteer-absence-db"
import { absenceDayDate, absenceDayKey, todayInZone } from "@/lib/volunteer-absence"
import { signupAbsenceHits, signupAbsenceParagraphs } from "@/lib/volunteer-absence-copy"
import { cancelledLinkSeries } from "@/lib/cancelled-link-series"
import { pageSeries } from "@/lib/registration-series-page"

const tooManyAttempts = () => tooManyRequestsResponse()

/** The personal page's workload notices (#1171): protected events only, committed missions only. */
async function personalWorkload(regs: { status: string; shift: { id: string; date: Date; startTime: string; endTime: string; status: string; placeId?: string | null } }[], mode: WorkloadMode, eventId: string, volunteerId: string): Promise<string[]> {
  if (!blocksWorkload(mode)) return []
  const held = regs.filter((r) => (r.status === "active" || r.status === "requested") && r.shift.status !== "cancelled").map((r) => r.shift)
  // The places' names for the travel messages, the person's birth date and own limits (#1171, lot 2).
  return workloadNotices(await withPlaceNames(prisma, held), mode, await readWorkloadPerson(prisma, eventId, volunteerId)).map((n) => n.text)
}

async function personalAbsenceNotice(regs: { status: string; shift: { date: Date } }[], volunteerId: string, today: string, organizationName: string): Promise<string[] | null> {
  const ahead = regs.filter((r) => absenceDayKey(r.shift.date) >= today)
  if (ahead.length === 0) return null
  const away = await absenceRanges(prisma, volunteerId, absenceDayDate(today))
  if (away.length === 0) return null
  const days = (waiting: boolean) => ahead.filter((r) => (r.status === "waiting") === waiting).map((r) => absenceDayKey(r.shift.date))
  const parts = signupAbsenceParagraphs({ held: signupAbsenceHits(days(false), away), waiting: signupAbsenceHits(days(true), away) }, organizationName)
  return parts.length > 0 ? parts : null
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  // Failed lookups count per IP, valid use per link (#609).
  if (await tokenLookupsBlocked(req)) return tooManyAttempts()

  const { token } = await params

  // Waiting and offered registrations open the page too (#374): the volunteer sees where they stand.
  const LIVE = [...LIVE_STATUSES]
  const registration = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: { in: LIVE } },
    include: {
      volunteer: true,
      event: {
        select: {
          id: true, title: true, slug: true, confirmationMessage: true, publicStatus: true,
          location: true, latitude: true, longitude: true, publicInstructions: true,
          dayContactName: true, dayContactPhone: true,
          cancelDeadlineDays: true, cancelDeadlineHours: true,
          // Workload protection (#1171): the limits this person's own programme is judged against.
          workloadProtectionEnabled: true, workloadPolicy: true, startDate: true,
          // Whether a sign-up for more shifts is possible (#988).
          endDate: true, registrationsOpen: true, registrationOpensAt: true, registrationClosesAt: true,
          pages: { select: { slug: true, title: true, roleNames: true }, orderBy: { displayOrder: "asc" } },
          // The sector leaders' names only (#560): never their email nor their link.
          sectorLeaders: { select: { roleName: true, name: true } },
          organization: { select: { name: true, slug: true, timeZone: true, registrantWord: true, replyToEmail: true, ...ORG_LIFECYCLE_SELECT } },
        },
      },
    },
  })

  if (!registration) {
    // A cancelled registration's link opens nothing, but may still stop the person's regular
    // activities. A 404 all the same: every other reader of this route forgets the link.
    const stoppable = await cancelledLinkSeries(token, new Date())
    if (stoppable) {
      if (!orgLinksOpen(stoppable.organization)) return orgUnavailableResponse()
      if (!(await tokenUseAllowed(token, "read"))) return tooManyAttempts()
      return NextResponse.json({ error: "Inscription introuvable ou déjà annulée.", stoppable: stoppable.series }, { status: 404 })
    }
    await recordTokenMiss(req)
    return notFoundResponse("Inscription introuvable ou déjà annulée.")
  }
  // Nothing of the page while the organisation is deactivated or suspended (src/lib/org-lifecycle.ts).
  if (!orgLinksOpen(registration.event.organization)) return orgUnavailableResponse()
  if (!(await tokenUseAllowed(token, "read"))) return tooManyAttempts()

  // Toutes les inscriptions actives du même bénévole pour le même événement
  const allRegistrations = await prisma.registration.findMany({
    where: {
      volunteerId: registration.volunteerId,
      eventId: registration.eventId,
      status: { in: LIVE },
    },
    include: { shift: true, groupLink: { select: { code: true } } },
    orderBy: [{ shift: { date: "asc" } }, { shift: { startTime: "asc" } }],
  })

  // « Mes réponses » (#984): the event's questions with this volunteer's own answers only, the
  // volunteer being the one of the link's registration.
  // Only the questions asked for the postes of their live registrations (#1140); the answers kept
  // for the others are shown apart, read-only.
  const { asked: questions, outOfScope } = splitByScope(
    await prisma.eventQuestion.findMany(myAnswersQuery(registration.eventId, registration.volunteerId)),
    allRegistrations.map((r) => r.shift.roleName),
  )

  const orgSlug = registration.event.organization.slug
  const baseUrl = orgBaseUrl(orgSlug)
  const eventUrl = `${baseUrl}/${registration.event.slug}`
  const { event } = registration
  const timeZone = orgTimeZone(registration.event.organization)
  const now = new Date()
  // The event's page with the organisation (`?org=` locally, #982): for more shifts (#988), with the
  // volunteer's group link, only while a sign-up is possible; for the page itself, while published.
  const publicUrl = eventPublicUrl(orgSlug, event.slug)
  const groupCode = volunteerGroupCode(allRegistrations, registration.id)
  const feedKey = calendarFeedKeyFromEnv()
  // Pages attached to a poste (#1324), for a confirmed place only, and only while the event is
  // published: the page opens on its public URL. A page attached to no poste stays in the general
  // « Infos de l'événement » list instead.
  const readBeforeFor = (roleName: string) =>
    event.publicStatus === "published"
      ? pagesForPostes(event.pages, [roleName]).map((p) => ({ title: p.title, url: `${eventUrl}/${p.slug}` }))
      : []
  // Series of dates (#1921): the person's live series, each date as it is now, and the repeated
  // slots they could follow. Their own data, behind their link.
  const { series, offers: seriesOffers } = await pageSeries({ volunteerId: registration.volunteerId, eventId: registration.eventId }, event, timeZone, now)
  return NextResponse.json({
    // Dates of theirs on this event, from today, that fall during an absence they declared (#1923):
    // the confirmation recalls it. Their own data, behind their link.
    absenceNotice: await personalAbsenceNotice(allRegistrations, registration.volunteerId, todayInZone(now, timeZone), registration.event.organization.name),
    series,
    seriesOffers,
    // What the « Avant ta mission » block falls back on (#560). The information pages only
    // open once the event is published: no link to a page that would answer 404.
    event: {
      id: event.id,
      title: event.title,
      slug: event.slug,
      location: event.location,
      latitude: event.latitude,
      longitude: event.longitude,
      publicInstructions: event.publicInstructions,
      pages: event.publicStatus === "published" ? event.pages.map((p) => ({ title: p.title, url: `${eventUrl}/${p.slug}` })) : [],
    },
    // Rendered here, sanitised, with the volunteer's variables (#1864): the pages only show it.
    confirmationHtml: confirmationHtml(registration.event.confirmationMessage, registration.volunteer.firstName, allRegistrations[0]?.shift),
    answers: myAnswerRows(questions),
    keptAnswers: keptAnswerRows(outOfScope),
    // Whether the answers can still change from this page (#984): the withdrawals' lock (#946).
    answersEdit: answersEditState({ registrations: allRegistrations, setting: event, timeZone, now }),
    orgHomeUrl: baseUrl,
    eventUrl,
    eventPageUrl: event.publicStatus === "published" ? publicUrl : null,
    signUpUrl: signUpUrl({ event, eventUrl: publicUrl, groupCode, now, timeZone }),
    timeZone,
    organizationName: registration.event.organization.name,
    registrantWord: registrantWordOf(registration.event.organization.registrantWord),
    // Workload protection (#1171): the limits the person's own programme no longer respects (left
    // by a cancellation, say), from their confirmed places and pending requests. Their own data,
    // behind their link; nothing for an event without protection.
    workload: await personalWorkload(allRegistrations, workloadModeOf(event, timeZone), registration.eventId, registration.volunteerId),
    // The calendar subscription of this link (#961): a read-only address of its own, never the link.
    calendarFeed: feedKey ? calendarFeedUrls(baseUrl, calendarFeedToken(registration.id, registration.editTokenHash, feedKey)) : null,
    // The newest email carrying the link, across the volunteer's registrations on this event (#376).
    linkEmailedAt: allRegistrations.reduce<Date | null>((m, r) => (r.linkEmailedAt && (!m || r.linkEmailedAt > m) ? r.linkEmailedAt : m), null),
    contactEmail: registration.event.organization.replyToEmail || process.env.EMAIL_REPLY_TO || null,
    volunteer: {
      firstName: registration.volunteer.firstName,
      lastName: registration.volunteer.lastName,
      email: registration.volunteer.email,
      availabilityPeriods: registration.volunteer.availabilityPeriods,
      availabilityNote: registration.volunteer.availabilityNote,
      // Same number admins and sector leaders see (contactPhone): the one given for this
      // registration, else for another of this event's registrations, else the profile's.
      phone: contactPhone({
        phone: registration.phone?.trim() || allRegistrations.find((r) => r.phone?.trim())?.phone,
        volunteer: registration.volunteer,
      }) ?? "",
    },
    registrations: allRegistrations.map((r) => ({
      id: r.id,
      editToken: registrationToken.reveal(r),
      status: r.status,
      // The series this date belongs to (#1921): shown in the series card, not twice.
      seriesId: r.seriesId,
      outsideVolunteering: r.outsideVolunteering,
      waitingPosition: r.waitingPosition,
      waitingExpiresAt: r.waitingExpiresAt,
      // Whether the volunteer can still cancel it by themself (#946), as of this answer: the
      // DELETE below decides again, so a page left open past the deadline is refused there.
      selfCancel: (() => {
        const state = selfCancelState({ status: r.status, shift: r.shift, setting: event, timeZone, now })
        return state.allowed ? { allowed: true, deadline: state.deadline } : { allowed: false, reason: state.reason }
      })(),
      shift: {
        id: r.shift.id,
        label: r.shift.label,
        roleName: r.shift.roleName,
        // The repeated slot it belongs to (#1921): the email's link finds its series offer by it.
        recurrenceId: r.shift.recurrenceId,
        date: r.shift.date,
        startTime: r.shift.startTime,
        endTime: r.shift.endTime,
        // The event's day-of contact (#560) stands in for a shift without a contact, and the role's
        // sector leaders are named, for a confirmed place only: never shown to someone on a
        // waitlist or awaiting approval.
        ...(r.status === "active"
          ? { ...withSectorLeaders(withDayContact(pickShiftInfo(r.shift, event), event), r.shift.roleName, event.sectorLeaders), readBefore: readBeforeFor(r.shift.roleName) }
          : pickShiftInfo(r.shift, event)),
      },
    })),
  })
}

export async function DELETE(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (await tokenLookupsBlocked(req)) return tooManyAttempts()

  const { token } = await params

  // The optional « Un mot pour … ? » (#559): validated before touching the
  // database. Never stored on the registration nor in the event log — only in the outbox row
  // built below, until it is sent (src/lib/retention.ts).
  const parsedBody = withdrawRequestSchema.safeParse(await req.json().catch(() => ({})))
  if (!parsedBody.success) return NextResponse.json({ error: "Message trop long." }, { status: 400 })
  const message = parsedBody.data.message?.trim() || null

  // Every live registration the personal page shows can be withdrawn: a place, a pending
  // request (#484), a waitlist entry or a spot offered from the waitlist.
  const registration = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: { in: [...WITHDRAWABLE_STATUSES] } },
    include: {
      volunteer: { select: { firstName: true, lastName: true, email: true } },
      shift: { select: { id: true, roleName: true, label: true, date: true, startTime: true, endTime: true, capacity: true } },
      event: { select: { id: true, title: true, organizationId: true, cancelDeadlineDays: true, cancelDeadlineHours: true, organization: { select: { slug: true, timeZone: true, ...ORG_LIFECYCLE_SELECT } } } },
    },
  })
  const plan = registration && planVolunteerWithdraw(registration.status)

  if (!registration || !plan) {
    await recordTokenMiss(req)
    return notFoundResponse("Inscription introuvable ou déjà annulée.")
  }
  // No withdrawal either: the registrations stay as they are while the organisation is closed.
  if (!orgLinksOpen(registration.event.organization)) return orgUnavailableResponse()
  if (!(await tokenUseAllowed(token, "withdraw"))) return tooManyAttempts()

  const timeZone = orgTimeZone(registration.event.organization)
  const outcome = await withdrawRegistration({ registration, message, now: new Date(), timeZone })
  if (outcome.kind === "already_settled") {
    return notFoundResponse("Inscription introuvable ou déjà annulée.")
  }
  if (outcome.kind === "refused") {
    return NextResponse.json({ error: outcome.error, code: "cancel_closed", reason: outcome.reason }, { status: 409 })
  }
  return NextResponse.json({ success: true })
}
