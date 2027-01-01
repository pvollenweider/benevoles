import { test, expect } from "@playwright/test"
import { seriousViolations } from "./helpers/axe"
import { renderSheet, type SheetShift } from "../src/lib/print-sheets"

/**
 * The printable documents of an event (« Rapports »): the sheets, the complete export and the
 * badges are HTML pages printed from the browser. They are the accessible version of what gets
 * printed: a PDF saved from the browser is only tagged for screen readers if the browser does it
 * (ACCESSIBILITE.md, « Limites connues »). axe-core on each, on the seeded event.
 */

const ORG_ADMIN_EMAIL = process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost"
const ORG_ADMIN_PASSWORD = process.env.ORG_ADMIN_PASSWORD ?? "e2e-org-admin-password"

// The week sheet twice: one page per week, and every day in one table (?jours=ensemble).
const SHEETS = ["day", "role", "week", "week?jours=ensemble", "week?jours=ensemble&papier=a3", "individual", "attendance", "phones", "answers"]

test("printable sheets, complete export and badges have no serious violation", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto("/admin/login")
  await page.getByLabel("Email").fill(ORG_ADMIN_EMAIL)
  await page.getByLabel("Mot de passe").fill(ORG_ADMIN_PASSWORD)
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard/)

  await page.goto("/admin/events")
  await page.getByRole("link", { name: /Spectacle/ }).first().click()
  await expect(page).toHaveURL(/\/admin\/events\/[^/]+$/)
  const base = `${new URL(page.url()).pathname.replace("/admin/events/", "/api/admin/events/")}/export`

  for (const path of [...SHEETS.map((s) => `sheets/${s}`), "pdf", "badges"]) {
    const res = await page.goto(`${base}/${path}`)
    expect(res?.status(), path).toBe(200)
    await expect(page, path).toHaveTitle(/\S/)
    expect.soft(await seriousViolations(page), path).toEqual([])
  }
})

test("the framed weekly count clears all five names in a dense A3 cell", async ({ page }) => {
  const volunteers = [
    ["Anna", "Müller"],
    ["Bilal", "El Amrani"],
    ["Chloé", "Dubois"],
    ["David", "Perret"],
    ["Emma", "Rossi"],
  ].map(([firstName, lastName]) => ({ firstName, lastName, email: null, phone: null }))
  const below: SheetShift = {
    id: "below", roleName: "Accueil", label: "Accueil", date: "2027-04-17", startTime: "09:00", endTime: "13:00",
    capacity: 6, minVolunteers: 4, registrations: volunteers.slice(0, 2),
  }
  const shared = { ...below, id: "shared", capacity: 3, minVolunteers: null, registrations: volunteers.slice(2) }
  const later = Array.from({ length: 8 }, (_, i) => ({
    ...below, id: `day-${i}`, date: `2027-04-${18 + i}`, minVolunteers: null, registrations: [],
  }))
  await page.setContent(renderSheet("week", {
    kind: "benevolat", eventTitle: "Permanences", organizationName: "Association", printedAt: "17 avril 2027",
    shifts: [below, shared, ...later], leaders: [], daysTogether: true, paperA3: true,
  }))

  const cell = page.locator("td.dense.below-minimum")
  const names = cell.getByRole("list")
  const frame = cell.locator(".week-minimum-frame")
  await expect(names.getByRole("listitem")).toHaveCount(5)
  await expect(frame).toHaveText("5/9")
  await expect(frame).toHaveCSS("font-weight", "700")
  await expect(cell.locator(".week-state .sr-only")).toHaveText("5 inscrits sur 9 places, dont un créneau sous le minimum de 4")
  for (const media of ["screen", "print"] as const) {
    await page.emulateMedia({ media })
    const namesBox = await names.boundingBox()
    const frameBox = await frame.boundingBox()
    expect(namesBox, media).not.toBeNull()
    expect(frameBox, media).not.toBeNull()
    expect(frameBox!.y, media).toBeGreaterThanOrEqual(namesBox!.y + namesBox!.height)
  }
})
