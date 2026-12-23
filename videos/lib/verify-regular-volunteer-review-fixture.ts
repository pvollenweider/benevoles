// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import assert from "node:assert/strict"
import type { PrismaClient } from "../../src/generated/prisma/client"
import { surnameOf } from "./fixture-names"
import { REGULAR_PERSON_EMAIL, regularFixture as fixture } from "./regular-volunteer-fixture"

/** Only the synthetic grocery and its cast, before rendered pixels leave for the review. */
export async function verifyRegularVolunteerReviewFixture(db: PrismaClient) {
  const url = new URL(process.env.DATABASE_URL ?? "")
  assert(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && url.pathname === "/benevoles_video", "Isolated local video database required")
  const org = await db.organization.findUniqueOrThrow({ where: { id: fixture.id }, include: { admins: true, volunteers: true, events: { include: { registrations: true } } } })
  assert(org.slug === fixture.slug && org.name === fixture.name && org.admins.length === 0)
  assert(org.volunteers.length <= 3 && org.volunteers.every(v => REGULAR_PERSON_EMAIL.test(v.email ?? "") && v.lastName === surnameOf(v.firstName) && !v.phone))
  assert(org.events.length === 1 && org.events[0].slug === fixture.eventSlug)
  assert(org.events[0].registrations.every(r => org.volunteers.some(v => v.id === r.volunteerId)))
}
