// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Demo of recurring permanences (#866): a self-managed grocery, « Épicerie de la Gare », with a
 * season built from the « Épicerie participative » template (caisse et accueil, mise en rayon,
 * réception des livraisons) and a few volunteers on the first dates.
 *
 * Its own organization: the village fête of scripts/seed-demo.ts (screenshots and videos) is left
 * untouched. Run on a throwaway database, after `prisma migrate deploy` and `prisma db seed`:
 *   DATABASE_URL=… npx tsx scripts/seed-demo-permanences.ts
 *
 * Idempotent: the organization is deleted and recreated. Dates are relative to today (the season
 * starts on the coming Monday). Every name is invented; emails use example.org.
 */

import { DEMO_ENGLISH, demoClient, demoText, inDemoLanguage, offerDemoLanguage } from "./demo-texts"
import { assertDisposableDatabase } from "../src/lib/disposable-database"
import { registrationToken } from "../src/lib/token-vault"
import { findTemplate, templateToEvent } from "../src/lib/event-templates"
import { addDays } from "../src/lib/shift-series"

export const DEMO_PERMANENCES_ORG_SLUG = "epicerie-de-la-gare"
/** Its organizer, signed in on the screenshots of this organization (same password as ORG_ADMIN_EMAIL). */
export const DEMO_PERMANENCES_ADMIN_EMAIL = "epicerie.admin@example.org"

// Wipes demo data first: never on a database that is not disposable (#1874).
assertDisposableDatabase("scripts/seed-demo-permanences.ts")
const prisma = demoClient()

const today = new Date().toISOString().slice(0, 10)
const toMonday = (8 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7 || 7
const SEASON_START = addDays(today, toMonday)

const PEOPLE: [string, string][] = [
  ["Aline", "Dupraz"], ["Bastien", "Meylan"], ["Céline", "Ruchet"], ["David", "Pasche"],
  ["Elsa", "Grandjean"], ["Fabien", "Matthey"], ["Gaëlle", "Rosset"], ["Henri", "Python"],
]

const email = (first: string, last: string) =>
  `${first}.${last}`.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase() + "@example.org"

async function main() {
  await prisma.organization.deleteMany({ where: { slug: DEMO_PERMANENCES_ORG_SLUG } })
  const org = await prisma.organization.create({
    data: { name: "Épicerie de la Gare", slug: DEMO_PERMANENCES_ORG_SLUG, publicTitle: "Bénévoles de l'Épicerie de la Gare", timeZone: "Europe/Zurich" },
  })
  await offerDemoLanguage(prisma, org.id)
  // Reuse the demo admin's password hash (scripts/seed-demo.ts does the same): no other secret.
  const demoAdmin = await prisma.adminUser.findFirstOrThrow({
    where: { organizationId: "default", email: process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost" },
    select: { passwordHash: true },
  })
  await prisma.adminUser.deleteMany({ where: { email: DEMO_PERMANENCES_ADMIN_EMAIL } })
  await prisma.adminUser.create({
    data: { organizationId: org.id, name: "Aline Dupraz", email: DEMO_PERMANENCES_ADMIN_EMAIL, passwordHash: demoAdmin.passwordHash, role: "admin", isActive: true },
  })

  const template = findTemplate("epicerie")!
  const draft = templateToEvent(template, { title: "Saison d'automne", startDate: SEASON_START }, "CH")
  const event = await prisma.event.create({
    data: {
      organizationId: org.id,
      slug: "saison-automne",
      title: draft.title,
      description: "L'épicerie est tenue par ses membres : chacun donne quelques heures par mois à la caisse, en rayon ou à la réception des livraisons.",
      location: "Rue de la Gare 12",
      publicStatus: "published",
      registrationsOpen: true,
      startDate: new Date(draft.startDate),
      endDate: new Date(draft.endDate),
    },
  })
  for (const { rule, shifts } of draft.recurrences) {
    const created = await prisma.shiftRecurrence.create({
      data: { ...rule, eventId: event.id, fromDate: new Date(rule.fromDate), untilDate: new Date(rule.untilDate) },
    })
    await prisma.shift.createMany({ data: shifts.map((s) => ({ ...s, eventId: event.id, date: new Date(s.date), status: "open", recurrenceId: created.id })) })
  }

  const people = await Promise.all(
    PEOPLE.map(([firstName, lastName]) => prisma.volunteer.create({ data: { organizationId: org.id, firstName, lastName, email: email(firstName, lastName) } })),
  )
  // The first two weeks partly filled, so the season reads as lived in: two people per cash-desk
  // evening, one at the shelves.
  const firstShifts = await prisma.shift.findMany({
    where: { eventId: event.id, date: { lt: new Date(addDays(SEASON_START, 14)) } },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  })
  let n = 0
  for (const shift of firstShifts) {
    const take = shift.roleName === demoText("Caisse et accueil") ? 2 : 1
    for (let i = 0; i < take; i++) {
      const v = people[n++ % people.length]
      await prisma.registration.create({
        data: { eventId: event.id, shiftId: shift.id, volunteerId: v.id, status: "active", source: "public_form", ...registrationToken.data(`demo-perm-${shift.id}-${v.id}`) },
      })
    }
  }

  // The first week of the weekly planning example shows a shift below its minimum.
  const firstWeekEnd = new Date(addDays(SEASON_START, 7))
  await prisma.shift.updateMany({ where: { eventId: event.id, roleName: "Mise en rayon", date: { lt: firstWeekEnd } }, data: { minVolunteers: 2 } })

  const shiftCount = await prisma.shift.count({ where: { eventId: event.id } })
  console.log(`Épicerie de la Gare : saison du ${draft.startDate} au ${draft.endDate}, ${draft.recurrences.length} permanences, ${shiftCount} créneaux.`)

  await seedTasksWeek(org.id, people)
}

/**
 * « Présences et tâches » (guide content/guide/presences-et-taches.md): one week of cash-desk
 * presences plus one cumulable poste per task, each with a single short Monday shift labelled with
 * the week. Its own event, so the season above and its captures and videos stay as they are.
 */
async function seedTasksWeek(organizationId: string, people: { id: string; firstName: string }[]) {
  const monday = SEASON_START
  const firstDay = new Date(`${monday}T00:00:00Z`).toLocaleDateString(DEMO_ENGLISH ? "en-GB" : "fr-CH", { day: "numeric", month: "long", timeZone: "UTC" })
  const weekLabel = DEMO_ENGLISH ? `Week of ${firstDay}` : `Semaine du ${firstDay}`
  const event = await prisma.event.create({
    data: {
      organizationId,
      slug: "presences-et-taches",
      title: "Présences et tâches",
      description: "Chacun dit quand il tient la caisse, et prend une tâche de la semaine s'il le souhaite.",
      location: "Rue de la Gare 12",
      publicStatus: "published",
      registrationsOpen: true,
      shiftRosterEnabled: true,
      startDate: new Date(monday),
      endDate: new Date(addDays(monday, 6)),
    },
  })
  const who = (first: string) => people.find((p) => p.firstName === first)!
  const shifts = [
    { roleName: "Caisse et accueil", date: addDays(monday, 1), startTime: "17:00", endTime: "19:30", capacity: 3, order: 0, overlap: false, people: ["Aline", "Bastien"] },
    { roleName: "Caisse et accueil", date: addDays(monday, 3), startTime: "17:00", endTime: "19:30", capacity: 3, order: 0, overlap: false, people: ["David", "Elsa"] },
    { roleName: "Caisse et accueil", date: addDays(monday, 5), startTime: "09:00", endTime: "12:00", capacity: 3, order: 0, overlap: false, people: ["Gaëlle", "Fabien"] },
    { roleName: "Commandes fournisseurs", date: monday, startTime: "09:00", endTime: "09:30", capacity: 1, order: 1, overlap: true, people: ["Céline"] },
    { roleName: "Inventaire du frigo", date: monday, startTime: "09:00", endTime: "09:30", capacity: 1, order: 2, overlap: true, people: ["Bastien"] },
    { roleName: "Affiches et lettre d'info", date: monday, startTime: "09:00", endTime: "09:30", capacity: 2, order: 3, overlap: true, people: ["Henri"] },
  ]
  for (const s of shifts) {
    const shift = await prisma.shift.create({
      data: {
        eventId: event.id, roleName: s.roleName, label: s.overlap ? weekLabel : s.roleName, date: new Date(s.date),
        startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, displayOrder: s.order, overlapAllowed: s.overlap, status: "open",
      },
    })
    for (const first of s.people) {
      const v = who(first)
      await prisma.registration.create({
        data: { eventId: event.id, shiftId: shift.id, volunteerId: v.id, status: "active", source: "public_form", ...registrationToken.data(`demo-tasks-${shift.id}-${v.id}`) },
      })
    }
  }
  console.log(`Épicerie de la Gare : « Présences et tâches », ${weekLabel}, ${shifts.length} créneaux.`)
}

inDemoLanguage(main)
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
