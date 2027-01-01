// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { serverTexts } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logOrgEvent } from "@/lib/org-log"
import { z } from "zod"
import { validationError } from "@/lib/api-error"
import { cappedText, memberTagsSchema } from "@/lib/text-limits-schema"
import { MEMBER_NAME_MAX, MEMBER_NOTES_MAX, MEMBER_PHONE_MAX } from "@/lib/text-limits"
import { availabilitySchema } from "@/lib/availability"
import { isUniqueViolation } from "@/lib/registration-capacity"
import { VOLUNTEER_ADMIN_SELECT } from "@/lib/admin-row-selects"

const say = serverTexts("memberAnswers")

const EMAIL_EXISTS = () => say("emailTaken")

const volunteerSchema = z.object({
  firstName: z.string().min(1).max(MEMBER_NAME_MAX),
  lastName: z.string().min(1).max(MEMBER_NAME_MAX),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal("")),
  phone: z.string().max(MEMBER_PHONE_MAX).optional(),
  tags: memberTagsSchema.optional(),
  notes: cappedText(MEMBER_NOTES_MAX, "memberNotes").optional(),
  active: z.boolean().optional(),
  availabilityPeriods: availabilitySchema.shape.availabilityPeriods.optional(),
  availabilityNote: availabilitySchema.shape.availabilityNote.optional(),
})

/** Most matches a member search returns (#1860). */
const MEMBER_SEARCH_LIMIT = 50

export async function GET(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const url = new URL(req.url)
  const search = url.searchParams.get("q")?.trim() ?? ""
  const tag = url.searchParams.get("tag")?.trim() ?? ""

  const volunteers = await db.volunteer.findMany({
    where: {
      ...(search
        ? {
            OR: [
              { firstName: { contains: search, mode: "insensitive" } },
              { lastName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(tag ? { tags: { has: tag } } : {}),
    },
    orderBy: [{ active: "desc" }, { lastName: "asc" }, { firstName: "asc" }],
    select: VOLUNTEER_ADMIN_SELECT,
    // A search answers its first matches only (#1860): a one-letter query of the manual-add or
    // merge search returned most of a large roster.
    ...(search ? { take: MEMBER_SEARCH_LIMIT } : {}),
  })

  return NextResponse.json(volunteers)
}

export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard

  const body = await req.json().catch(() => null)
  const parsed = volunteerSchema.safeParse(body)
  if (!parsed.success) {
    return validationError(parsed.error)
  }
  const data = parsed.data

  if (data.email) {
    const existing = await db.volunteer.findFirst({ where: { email: data.email } })
    if (existing) {
      return NextResponse.json({ error: EMAIL_EXISTS() }, { status: 409 })
    }
  }

  let volunteer
  try {
    volunteer = await db.volunteer.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email || null,
        phone: data.phone || null,
        tags: data.tags ?? [],
        notes: data.notes || null,
        active: data.active ?? true,
        availabilityPeriods: data.availabilityPeriods ?? [],
        availabilityNote: data.availabilityNote ?? null,
      },
      select: VOLUNTEER_ADMIN_SELECT,
    })
  } catch (e) {
    // Two simultaneous adds of one address: the second passes the check above and hits the unique key.
    if (isUniqueViolation(e)) return NextResponse.json({ error: EMAIL_EXISTS() }, { status: 409 })
    throw e
  }

  await logOrgEvent({
    organizationId,
    actor: adminActor(guard.session),
    action: "member.created",
    entityType: "Member",
    entityId: volunteer.id,
  })

  return NextResponse.json(volunteer, { status: 201 })
}
