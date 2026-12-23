// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Fixture of the two volunteer videos about a regular slot: a grocery open on the 2nd Thursday of
 * the month, January to June of the coming year, on its own synthetic organisation. « signup »
 * leaves Léa unregistered; « leave » gives Léa and Nicolas their six dates. Reset guard: only an
 * organisation holding nothing but this fixture's people is emptied. Called through
 * scripts/seed-video-scenario.ts, which refuses any database but the video one.
 */
import assert from "node:assert/strict"
import type { PrismaClient } from "../src/generated/prisma/client"
import { registrationToken } from "../src/lib/token-vault"
import { recurrenceDays } from "../src/lib/shift-recurrence"
import { surnameOf } from "../videos/lib/fixture-names"
import { REGULAR_PERSON_EMAIL, regularFixture as fixture, regularSeason } from "../videos/lib/regular-volunteer-fixture"

export async function seedVideoRegularVolunteer(db: PrismaClient, mode: "signup" | "leave") {
  const previous = await db.organization.findUnique({ where: { id: fixture.id }, include: { admins: true, volunteers: true } })
  if (previous) {
    assert.equal(previous.slug, fixture.slug, "video-epicerie organisation has an unexpected slug")
    assert(previous.admins.length === 0 && previous.volunteers.every((v) => REGULAR_PERSON_EMAIL.test(v.email ?? "")), "video-epicerie organisation holds an unknown person")
    await db.event.deleteMany({ where: { organizationId: fixture.id } })
    await db.volunteer.deleteMany({ where: { organizationId: fixture.id } })
    await db.orgLog.deleteMany({ where: { organizationId: fixture.id } })
  }
  const org = { name: fixture.name, timeZone: "Europe/Zurich", active: true, suspendedAt: null, volunteerConventionEnabled: false, outboundEmailApprovedAt: new Date(), publicationApprovedAt: new Date() }
  await db.organization.upsert({ where: { id: fixture.id }, create: { id: fixture.id, slug: fixture.slug, ...org }, update: org })

  const season = regularSeason(new Date())
  const event = await db.event.create({ data: {
    organizationId: fixture.id, slug: fixture.eventSlug, title: fixture.eventTitle,
    description: "L'épicerie est tenue par ses membres : chacun donne quelques heures par mois.",
    location: "Rue de la Gare 12", publicStatus: "published", registrationsOpen: true,
    startDate: new Date(season.from), endDate: new Date(season.until),
  } })
  const rules = [
    { roleName: fixture.role, weekday: 4 as const, week: 2 as const, startTime: fixture.startTime, endTime: fixture.endTime, slotMinutes: 150 },
    { roleName: "Mise en rayon", weekday: 6 as const, week: 1 as const, startTime: "09:00", endTime: "11:00", slotMinutes: 120 },
  ]
  for (const [index, r] of rules.entries()) {
    const { days } = recurrenceDays({ from: season.from, until: season.until, weekdays: [r.weekday], everyWeeks: 1, monthWeeks: [r.week], holidays: "none", closures: [] })
    assert.equal(days.length, 6, "One date a month from January to June")
    const slot = { roleName: r.roleName, label: r.roleName, startTime: r.startTime, endTime: r.endTime, capacity: 3 }
    const rule = await db.shiftRecurrence.create({ data: { ...slot, eventId: event.id, weekdays: [r.weekday], monthWeeks: [r.week], slotMinutes: r.slotMinutes, fromDate: new Date(season.from), untilDate: new Date(season.until) } })
    await db.shift.createMany({ data: days.map((day) => ({ ...slot, eventId: event.id, date: new Date(day), status: "open", recurrenceId: rule.id, displayOrder: index })) })
  }

  if (mode === "leave") {
    const { orgLinkTokenData } = await import("../src/lib/org-link")
    const shifts = await db.shift.findMany({ where: { eventId: event.id, roleName: fixture.role }, orderBy: { date: "asc" } })
    for (const key of ["lea", "nicolas"] as const) {
      const person = fixture.people[key]
      const volunteer = await db.volunteer.create({ data: {
        organizationId: fixture.id, firstName: person.firstName, lastName: surnameOf(person.firstName), email: person.email,
        ...(key === "lea" ? orgLinkTokenData(fixture.leaOrgToken) : {}),
      } })
      const series = await db.registrationSeries.create({ data: { eventId: event.id, volunteerId: volunteer.id, recurrenceId: shifts[0].recurrenceId, startTime: fixture.startTime, fromDay: shifts[0].date } })
      for (const [index, shift] of shifts.entries()) {
        const token = key === "nicolas" && index === 0 ? fixture.nicolasToken : `demo-epicerie-${key}-date-${index}-0001`
        const registration = await db.registration.create({ data: { eventId: event.id, shiftId: shift.id, volunteerId: volunteer.id, seriesId: series.id, status: "active", source: "public_form", ...registrationToken.data(token) } })
        await db.registrationSeriesDate.create({ data: { seriesId: series.id, day: shift.date, outcome: "registered", registrationId: registration.id, notifiedAt: new Date() } })
      }
    }
  }
  // Repeated local takes share one browser IP: an earlier take's counters must not hold this one.
  await db.rateLimit.deleteMany()
  console.log(`✓ Regular volunteer fixture (${mode}): « ${fixture.role} », ${fixture.rhythm}, ${season.from} → ${season.until}`)
}
