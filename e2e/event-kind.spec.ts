import { test, expect, type Page } from "@playwright/test"
import { Client } from "pg"
import { createPublicEvent, publicSignUp, randomIp } from "./helpers/public-signup"

/**
 * An activity (#2049): a course or a workshop, whose pages never speak of volunteering. In a
 * browser and on the real server, because the kind is read by each page on its own. Raw `pg`: no
 * screen offers the choice yet.
 */

const NOT_FOR_AN_ACTIVITY = /bénévol|mission|(?<!\p{L})postes?(?!\p{L})|engagement|cherche (encore )?du monde/iu

async function setKind(eventId: string, kind: string) {
  const db = new Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()
  try {
    await db.query('UPDATE "Event" SET kind = $2 WHERE id = $1', [eventId, kind])
  } finally {
    await db.end()
  }
}

/** Every text shown or read aloud, without the convention, still asked of everyone for now. */
const said = async (page: Page) => (await page.evaluate(() => [
  document.title,
  document.body.innerText,
  ...[...document.body.querySelectorAll("[aria-label],[title],[alt],[placeholder]")].flatMap((e) => ["aria-label", "title", "alt", "placeholder"].map((a) => e.getAttribute(a) ?? "")),
].join("\n"))).replaceAll(/convention des bénévoles/gi, "")

test.beforeEach(async ({ page }) => { await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() }) })

test("from the schedule to « Mes inscriptions », an activity never speaks of volunteering", async ({ page, browser }) => {
  const event = await createPublicEvent(browser, `Yoga du mardi ${Date.now()}`, [{ label: "Yoga doux", startTime: "18:00", endTime: "19:00" }, { label: "Yoga dynamique", startTime: "19:30", endTime: "20:30" }])
  await setKind(event.eventId, "activite")

  await page.goto(`/${event.slug}?org=default`)
  await expect(page.getByRole("link", { name: "Guide d'inscription" })).toBeVisible()
  // What a shared link shows.
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /^Yoga du mardi .*, avec /)
  await page.getByRole("button", { name: /Yoga doux[^:]* : sélectionner/ }).first().click()
  await page.getByRole("button", { name: /^Continuer/ }).filter({ visible: true }).first().click()
  await expect(page.getByRole("checkbox", { name: /organiser ma participation à cette activité et aux suivantes/ })).toBeVisible()
  expect(await said(page)).not.toMatch(NOT_FOR_AN_ACTIVITY)

  await page.getByLabel(/^Prénom/).fill("Aline")
  await page.getByLabel(/^Nom/).fill(`Dubois${Date.now()}`)
  await page.getByLabel(/^Email/).fill(`aline.${Date.now()}@example.org`)
  await page.getByRole("radio", { name: "Personne anonyme" }).check()
  for (const box of await page.getByRole("checkbox").all()) await box.check()
  await page.getByRole("button", { name: "Confirmer mon inscription" }).click()
  await page.waitForURL(/\/success/)
  await expect(page.getByText(/^Ta demande est enregistrée\. Vérifie tes emails/)).toBeVisible()
  expect(await said(page)).not.toMatch(NOT_FOR_AN_ACTIVITY)

  const token = await publicSignUp(page, event, [event.shifts[1].id])
  await page.goto(`/my/${token}`)
  await expect(page.getByRole("heading", { name: "Avant ton activité" })).toBeVisible()
  expect(await said(page)).not.toMatch(NOT_FOR_AN_ACTIVITY)
})

test("the same event as volunteering keeps its words", async ({ page, browser }) => {
  const event = await createPublicEvent(browser, `Fête du parc ${Date.now()}`, [{ label: "Buvette", startTime: "10:00", endTime: "12:00" }])
  const token = await publicSignUp(page, event, [event.shifts[0].id])
  await page.goto(`/my/${token}`)
  await expect(page.getByRole("heading", { name: "Avant ta mission" })).toBeVisible()
})
