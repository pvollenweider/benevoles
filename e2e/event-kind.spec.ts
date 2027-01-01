import { test, expect, type Browser, type Page } from "@playwright/test"
import { createPublicEvent, publicSignUp, randomIp } from "./helpers/public-signup"

/**
 * An activity (#2049): a course or a workshop, whose pages never speak of volunteering. In a
 * browser and on the real server, because the kind is read by each page on its own.
 */

const NOT_FOR_AN_ACTIVITY = /bénévol|mission|(?<!\p{L})postes?(?!\p{L})|engagement|cherche (encore )?du monde/iu

/** The organiser's own path: the card of the event's information page, then its confirmation. Gives their page back. */
async function makeActivity(browser: Browser, eventId: string): Promise<Page> {
  const page = await browser.newPage()
  await page.goto("/admin/login")
  await page.getByLabel("Email").fill(process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost")
  await page.getByLabel("Mot de passe").fill(process.env.ORG_ADMIN_PASSWORD ?? "e2e-org-admin-password")
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard/)
  await page.goto(`/admin/events/${eventId}/edit`)
  await expect(page.getByRole("checkbox", { name: "Appels aux remplaçants" })).toBeVisible()
  await page.getByRole("radio", { name: "Activité", exact: true }).check()
  await page.getByRole("button", { name: "Enregistrer le type" }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Passer en « Activité »" }).click()
  await expect(page.getByText("Type enregistré : « Activité ».")).toBeVisible()
  // The settings only volunteering has leave the page.
  await expect(page.getByRole("checkbox", { name: "Appels aux remplaçants" })).toHaveCount(0)
  return page
}

/** Every text shown or read aloud. */
const said = async (page: Page) => page.evaluate(() => [
  document.title,
  document.body.innerText,
  ...[...document.body.querySelectorAll("[aria-label],[title],[alt],[placeholder]")].flatMap((e) => ["aria-label", "title", "alt", "placeholder"].map((a) => e.getAttribute(a) ?? "")),
].join("\n"))

test.beforeEach(async ({ page }) => { await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() }) })

test("from the schedule to « Mes inscriptions », an activity never speaks of volunteering", async ({ page, browser }) => {
  const event = await createPublicEvent(browser, `Yoga du mardi ${Date.now()}`, [{ label: "Yoga doux", startTime: "18:00", endTime: "19:00" }, { label: "Yoga dynamique", startTime: "19:30", endTime: "20:30" }])
  await (await makeActivity(browser, event.eventId)).close()

  await page.goto(`/${event.slug}?org=default`)
  await expect(page.getByRole("link", { name: "Guide d'inscription" })).toBeVisible()
  // What a shared link shows.
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", /^Yoga du mardi .*, avec /)
  await page.getByRole("button", { name: /Yoga doux[^:]* : sélectionner/ }).first().click()
  await page.getByRole("button", { name: /^Continuer/ }).filter({ visible: true }).first().click()
  await expect(page.getByRole("checkbox", { name: /organiser ma participation à cette activité et aux suivantes/ })).toBeVisible()
  // Volunteering only: no convention to accept.
  await expect(page.locator("#reg-charter")).toHaveCount(0)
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

test("the organiser's planning speaks of activities, and a volunteering event's of postes", async ({ browser }) => {
  const course = await createPublicEvent(browser, `Cours ${Date.now()}`, [{ label: "Yoga doux", startTime: "18:00", endTime: "19:00" }])
  const fair = await createPublicEvent(browser, `Kermesse ${Date.now()}`, [{ label: "Buvette", startTime: "10:00", endTime: "12:00" }])
  const page = await makeActivity(browser, course.eventId)

  await page.goto(`/admin/events/${course.eventId}/shifts`)
  await page.getByRole("button", { name: "Gérer les activités" }).click()
  await expect(page.getByRole("button", { name: /^Renommer l'activité/ }).first()).toBeVisible()
  await expect(page.getByRole("button", { name: /du poste|le poste/ })).toHaveCount(0)
  await page.goto(`/admin/events/${course.eventId}/staffing`)
  await expect(page.getByRole("heading", { name: /^Activités sans personne/ })).toBeVisible()
  await page.goto(`/admin/events/${course.eventId}/sector-leaders`)
  await expect(page.getByText(/responsables d'une activité/).first()).toBeVisible()

  await page.goto(`/admin/events/${course.eventId}/registrations`)
  await expect(page.getByLabel("Filtrer par activité")).toBeVisible()
  await page.goto(`/admin/events/${course.eventId}/message`)
  await expect(page.getByRole("radio", { name: "Toutes les personnes inscrites" })).toBeVisible()
  // The help link carries the name of its guide.
  await expect(page.getByRole("main").getByText(/bénévole/).filter({ hasNotText: "Aide :" })).toHaveCount(0)

  await page.goto(`/admin/events/${fair.eventId}/shifts`)
  await expect(page.getByRole("button", { name: "Gérer les postes" })).toBeVisible()
  await page.close()
})

test("no page of an activity speaks of volunteers or postes to its organiser", async ({ browser }) => {
  test.slow()
  const course = await createPublicEvent(browser, `Atelier ${Date.now()}`, [{ label: "Poterie", startTime: "18:00", endTime: "19:00" }])
  const page = await makeActivity(browser, course.eventId)
  const wrong = /bénévoles?(?!\p{L})|(?<!\p{L})postes?(?!\p{L})/iu
  // Kept on purpose: the names of the guides, the variable {poste} of a message, and the choice between the two kinds.
  const left = (text: string) => text.replace(/^(Aide\s:|Guide bénévole).*$/gm, "").replaceAll("{poste}", "").replace("Les textes automatiques ne parlent pas de bénévoles.", "")
  for (const path of ["", "/shifts", "/staffing", "/sector-leaders", "/registrations", "/message", "/questions", "/print", "/edit", "/preview", "/log", "/qr", "/share", "/pages", "/invitations", "/duplicate", "/day-of"]) {
    await page.goto(`/admin/events/${course.eventId}${path}`)
    await expect(page.getByRole("main")).toBeVisible()
    expect.soft(left(await page.getByRole("main").innerText()), path || "overview").not.toMatch(wrong)
  }
  for (const view of ["day", "role", "week", "individual", "attendance", "phones", "answers"]) {
    await page.goto(`/api/admin/events/${course.eventId}/export/sheets/${view}`)
    expect.soft(await page.locator("body").innerText(), view).not.toMatch(wrong)
  }
  await page.close()
})

test("the same event as volunteering keeps its words", async ({ page, browser }) => {
  const event = await createPublicEvent(browser, `Fête du parc ${Date.now()}`, [{ label: "Buvette", startTime: "10:00", endTime: "12:00" }])
  const token = await publicSignUp(page, event, [event.shifts[0].id])
  await page.goto(`/my/${token}`)
  await expect(page.getByRole("heading", { name: "Avant ta mission" })).toBeVisible()
})
