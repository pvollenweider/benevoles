import { readFile } from "node:fs/promises"
import { test, expect } from "@playwright/test"

/**
 * « Planning de la semaine » (#1507) as an organiser uses it: from the event's « Documents » page
 * to the sheet in a new tab, the link that hides and shows the number of registered people, and
 * the same grid as a CSV. On the seeded event; nothing here depends on today's date.
 */
const ORG_ADMIN_EMAIL = process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost"
const ORG_ADMIN_PASSWORD = process.env.ORG_ADMIN_PASSWORD ?? "e2e-org-admin-password"

test("week sheet from the documents page: table, counts toggle and CSV", async ({ page }) => {
  await page.goto("/admin/login")
  await page.getByLabel("Email").fill(ORG_ADMIN_EMAIL)
  await page.getByLabel("Mot de passe").fill(ORG_ADMIN_PASSWORD)
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard/)

  await page.goto("/admin/events")
  await page.getByRole("link", { name: /Spectacle/ }).first().click()
  await expect(page).toHaveURL(/\/admin\/events\/[^/]+$/)
  await page.goto(`${new URL(page.url()).pathname}/print`)
  await expect(page.getByRole("heading", { level: 1, name: "Documents à imprimer" })).toBeVisible()
  const forVolunteers = page.getByRole("region", { name: "À afficher ou à remettre aux bénévoles" })

  // The sheet opens in a new tab.
  const [sheet] = await Promise.all([
    page.context().waitForEvent("page"),
    forVolunteers.getByRole("link", { name: "Planning de la semaine (ouvre dans un nouvel onglet)", exact: true }).click(),
  ])
  await sheet.waitForLoadState()
  await expect(sheet).toHaveURL(/\/export\/sheets\/week$/)

  // Days as column headers, one header per row.
  const table = sheet.getByRole("table").first()
  await expect(table).toBeVisible()
  const columns = table.getByRole("columnheader")
  await expect(columns.first()).toHaveText(/horaire/i)
  expect(await columns.count()).toBeGreaterThan(1)
  await expect(columns.nth(1)).toHaveText(/(lun|mar|mer|jeu|ven|sam|dim)\./)
  const rows = table.locator("tbody tr")
  expect(await rows.count()).toBeGreaterThan(0)
  for (const row of await rows.all()) await expect(row.getByRole("rowheader")).toHaveCount(1)

  // With the counts: the legend, and each cell of a shift says how full it is.
  const counted = sheet.locator("td[data-fill]")
  expect(await counted.count()).toBeGreaterThan(0)
  await expect(sheet.getByText("Légende :")).toBeVisible()

  await sheet.getByRole("link", { name: "Masquer le nombre d'inscrits" }).click()
  await expect(sheet).toHaveURL(/[?&]inscrits=masquer(&|$)/)
  await expect(sheet.getByRole("table").first()).toBeVisible()
  await expect(counted).toHaveCount(0)
  await expect(sheet.getByText("Légende :")).toHaveCount(0)

  await sheet.getByRole("link", { name: "Afficher le nombre d'inscrits" }).click()
  await expect(sheet).not.toHaveURL(/inscrits=masquer/)
  expect(await counted.count()).toBeGreaterThan(0)
  await expect(sheet.getByText("Légende :")).toBeVisible()
  await sheet.close()

  // The same grid for a spreadsheet.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    forVolunteers.getByRole("link", { name: /^Planning de la semaine \(CSV\)/ }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^planning-semaine-.+\.csv$/)
  const csv = await readFile(await download.path(), "utf8")
  // A byte order mark may come first (spreadsheets read the accents with it).
  expect(csv.replace(/^﻿/, "").split(/\r?\n/)[0]).toMatch(/^"?Semaine du /)
})
