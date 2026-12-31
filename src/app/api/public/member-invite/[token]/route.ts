// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { NextResponse } from "next/server"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { resolveOrgSlug } from "@/lib/resolve-org"
import { linkToken } from "@/lib/token-vault"
import { allowedReservedRoles, reservedRoles } from "@/lib/role-reservation"
import { publicShifts } from "@/lib/role-assignment"
import { myAnswerRows, myAnswersQuery } from "@/lib/my-answers"

const replies = frenchAnswers("replies")

/** One answer for every refusal: an unknown, revoked or foreign invitation looks the same (#541). */
const invalid = () => notFoundResponse(replies("linkGone"))

/** The event page reads it once per load; above this, someone is trying tokens. */
const MEMBER_INVITE_READS_PER_HOUR = 30

/**
 * Public endpoint that resolves a MemberInvite token to the volunteer info
 * needed to pre-fill the registration form. Validates that the invite
 * belongs to the same event as the requested slug, and to the organization of the host.
 * Rate limited per client IP before anything is read (#541): the answer holds the member's
 * name, email and phone.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const rl = await rateLimit(getClientIp(req), "member-invite-read", MEMBER_INVITE_READS_PER_HOUR, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse()

  const { token } = await params
  const url = new URL(req.url)
  const expectedSlug = url.searchParams.get("slug")

  const invite = await prisma.memberInvite.findUnique({
    where: linkToken.where(token),
    include: {
      volunteer: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          active: true,
          tags: true,
        },
      },
      event: { select: { id: true, slug: true, organizationId: true, organization: { select: ORG_LIFECYCLE_SELECT }, shifts: { where: { status: { not: "cancelled" } }, select: { roleName: true, reservedTags: true, reservedQuestionId: true, assignedOnly: true } } } },
    },
  })

  if (!invite || !invite.volunteer.active) return invalid()

  // Defense: refuse to leak volunteer info if the token does not match the
  // event the visitor is currently looking at.
  if (expectedSlug && invite.event.slug !== expectedSlug) return invalid()

  // Nor on another organization's site (#541): event slugs are only unique per organization.
  // The header comes from the proxy alone; without one (no org subdomain), the slug check holds.
  const orgSlug = (await headers()).get("x-org-slug")
  if (orgSlug) {
    const resolved = await resolveOrgSlug(orgSlug)
    if (!resolved || resolved.org.id !== invite.event.organizationId) return invalid()
  }
  // After the host checks (a foreign invitation answers the same 404), and whatever the host: the
  // main domain carries no organisation the proxy could have checked.
  if (!orgLinksOpen(invite.event.organization)) return orgUnavailableResponse()

  // The member's own answers (#962): the form starts from them, so a shift reserved to an answer is
  // bookable without retyping it. The invitation already proves the address.
  const answers = invite.event.shifts.some((s) => s.reservedQuestionId)
    ? myAnswerRows(await prisma.eventQuestion.findMany(myAnswersQuery(invite.event.id, invite.volunteer.id)))
    : []
  return NextResponse.json({
    eventSlug: invite.event.slug,
    answers,
    // The reserved roles (#470) this invitation opens; the member's tags themselves stay private. A
    // role assigned by the organisation only (#1145) is never one: no invitation opens it.
    reservedRolesAllowed: allowedReservedRoles(reservedRoles(publicShifts(invite.event.shifts)), invite.volunteer.tags),
    // Whether this link already answered « pas disponible » (#558): the page shows that instead
    // of the decline button, without a second request.
    declined: !!invite.declinedAt,
    member: {
      firstName: invite.volunteer.firstName,
      lastName: invite.volunteer.lastName,
      email: invite.volunteer.email ?? "",
      phone: invite.volunteer.phone ?? "",
    },
  })
}
