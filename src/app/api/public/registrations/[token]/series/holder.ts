// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT } from "@/lib/org-lifecycle"
import { registrationToken } from "@/lib/token-vault"
import { LIVE_STATUSES } from "@/lib/registration-capacity"

/** Shared by the series routes of a personal link (#1921): the link's person and event. */

const NO_STORE = { "Cache-Control": "private, no-store" }
export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })
export const tooManyAttempts = () => json({ error: "Trop de tentatives." }, 429)
export const notFound = () => json({ error: "Inscription introuvable ou déjà annulée." }, 404)

/** The link's registration, its volunteer and event; null when the link opens nothing. */
export async function seriesHolder(token: string) {
  return prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: { in: [...LIVE_STATUSES] } },
    select: {
      volunteerId: true,
      eventId: true,
      volunteer: { select: { erasedAt: true, mergedIntoId: true } },
      event: {
        select: {
          publicStatus: true, registrationsOpen: true, registrationOpensAt: true, registrationClosesAt: true,
          cancelDeadlineDays: true, cancelDeadlineHours: true,
          organization: { select: { timeZone: true, ...ORG_LIFECYCLE_SELECT } },
        },
      },
    },
  })
}
