// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import assert from "node:assert/strict"
import type { PrismaClient } from "../../src/generated/prisma/client"
import { surnameOf } from "./fixture-names"
import { NOTES_PERSON_EMAIL, notesFixture as fixture } from "./team-notes-fixture"

/** Only the synthetic café, its organiser and its cast, before rendered pixels leave for the review. */
export async function verifyTeamNotesReviewFixture(db: PrismaClient) {
  const url = new URL(process.env.DATABASE_URL ?? "")
  assert(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && url.pathname === "/benevoles_video", "Isolated local video database required")
  const org = await db.organization.findUniqueOrThrow({ where: { id: fixture.id }, include: { admins: true, volunteers: true, events: { include: { registrations: true, teamNotes: true } } } })
  assert(org.slug === fixture.slug && org.name === fixture.name)
  assert(org.admins.length === 1 && org.admins[0].id === fixture.owner.id && org.admins[0].email === fixture.owner.email)
  assert(org.volunteers.length === Object.keys(fixture.people).length && org.volunteers.every(v => NOTES_PERSON_EMAIL.test(v.email ?? "") && v.lastName === surnameOf(v.firstName) && !v.phone))
  assert(org.events.length === 1 && org.events[0].id === fixture.eventId)
  assert(org.events[0].registrations.every(r => org.volunteers.some(v => v.id === r.volunteerId)))
  assert(org.events[0].teamNotes.every(n => n.text === fixture.oldNote || n.text === fixture.newNote), "Only the two scripted notes")
}
