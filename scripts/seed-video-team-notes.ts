// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Fixture of the TEAM_NOTES video: a community café whose bar is held by successive teams, on its
 * own synthetic organisation. Sarah's shift is under way, Lucas holds the next one, and Noah left a
 * note the week before; the setting is off, the take turns it on. Reset guard: only an organisation
 * holding nothing but this fixture's people is emptied. Called through
 * scripts/seed-video-scenario.ts, which refuses any database but the video one.
 */
import assert from "node:assert/strict"
import bcrypt from "bcryptjs"
import type { PrismaClient } from "../src/generated/prisma/client"
import { registrationToken } from "../src/lib/token-vault"
import { fullNameOf, surnameOf } from "../videos/lib/fixture-names"
import { NOTES_PERSON_EMAIL, notesDay, notesFixture as fixture, notesShift } from "../videos/lib/team-notes-fixture"

export async function seedVideoTeamNotes(db: PrismaClient) {
  const previous = await db.organization.findUnique({ where: { id: fixture.id }, include: { admins: true, volunteers: true } })
  if (previous) {
    assert.equal(previous.slug, fixture.slug, "video-cafe organisation has an unexpected slug")
    assert(previous.admins.every((a) => a.id === fixture.owner.id && a.email === fixture.owner.email), "video-cafe organisation has an unknown account")
    assert(previous.volunteers.every((v) => NOTES_PERSON_EMAIL.test(v.email ?? "")), "video-cafe organisation holds an unknown person")
    await db.event.deleteMany({ where: { organizationId: fixture.id } })
    await db.volunteer.deleteMany({ where: { organizationId: fixture.id } })
    await db.orgLog.deleteMany({ where: { organizationId: fixture.id } })
  }
  const org = { name: fixture.name, timeZone: "Europe/Zurich", active: true, suspendedAt: null, volunteerConventionEnabled: false, outboundEmailApprovedAt: new Date(), publicationApprovedAt: new Date() }
  await db.organization.upsert({ where: { id: fixture.id }, create: { id: fixture.id, slug: fixture.slug, ...org }, update: org })
  const passwordHash = await bcrypt.hash(process.env.ORG_ADMIN_PASSWORD ?? "e2e-org-admin-password", 10)
  const owner = { organizationId: fixture.id, email: fixture.owner.email, name: fullNameOf(fixture.owner.firstName), role: "admin", isActive: true, passwordHash, receiveProductUpdates: false }
  await db.adminUser.upsert({ where: { id: fixture.owner.id }, create: { id: fixture.owner.id, ...owner }, update: owner })

  const today = notesShift(new Date())
  await db.event.create({ data: {
    id: fixture.eventId, organizationId: fixture.id, slug: fixture.eventSlug, title: fixture.eventTitle,
    description: "Le café est tenu par ses bénévoles, une équipe après l'autre.",
    location: "Place du village, Montvert", publicStatus: "published", registrationsOpen: true, teamNotesEnabled: false,
    startDate: new Date(notesDay(today.day, -21)), endDate: new Date(notesDay(today.day, 90)),
  } })
  const volunteers = new Map<string, string>()
  for (const [key, person] of Object.entries(fixture.people)) {
    const row = await db.volunteer.create({ data: { organizationId: fixture.id, firstName: person.firstName, lastName: surnameOf(person.firstName), email: person.email } })
    volunteers.set(key, row.id)
  }
  // One shift a week ago, today's, tomorrow's, then the weeks ahead.
  for (const [offset, team] of [[-7, ["noah"]], [0, ["sarah", "aline"]], [1, ["lucas"]], [7, ["noah"]], [14, ["sarah"]]] as const) {
    const shift = await db.shift.create({ data: { eventId: fixture.eventId, roleName: fixture.role, label: fixture.role, date: new Date(notesDay(today.day, offset)), startTime: today.startTime, endTime: today.endTime, capacity: 2, status: "open" } })
    for (const key of team) {
      const token = offset === 0 && key === "sarah" ? fixture.sarahToken : key === "lucas" ? fixture.lucasToken : `demo-cafe-${key}-day-${offset + 7}-0001`
      const volunteerId = volunteers.get(key)!
      await db.registration.create({ data: { eventId: fixture.eventId, shiftId: shift.id, volunteerId, status: "active", source: "public_form", ...registrationToken.data(token) } })
      if (offset === -7) await db.teamNote.create({ data: { eventId: fixture.eventId, shiftId: shift.id, volunteerId, text: fixture.oldNote, createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } })
    }
  }
  // Repeated local takes share one browser IP: an earlier take's counters must not hold this one.
  await db.rateLimit.deleteMany()
  console.log(`✓ Team notes fixture: « ${fixture.role} », today ${today.startTime}-${today.endTime}, notes off, one old note`)
}
