import { test, expect } from "@playwright/test"
import { seriousViolations } from "./helpers/axe"
import { waitForHydration } from "./helpers/hydration"
import { createPublicEvent, publicSignUp, randomIp, type PublicEvent } from "./helpers/public-signup"
import { getMessageText, waitForMessage } from "./helpers/mailpit"

/**
 * « Toutes mes inscriptions » (/mes-inscriptions/<token>), reached by the link of a real email. Its
 * texts come from the catalogue (#648): the route gives the page only the parts it reads, which a
 * component test, given the whole catalogue, cannot check.
 */

const title = `E2E Toutes mes inscriptions ${Date.now()}`
let event: PublicEvent

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000)
  event = await createPublicEvent(browser, title, [{ label: "Bar", startTime: "10:00", endTime: "12:00", capacity: 5 }])
})

test("the page of every registration, then a withdrawal that empties it", async ({ page }) => {
  test.setTimeout(90_000)
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() })
  const errors: string[] = []
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()) })
  await publicSignUp(page, event, [event.shifts[0].id])
  const token = (await getMessageText((await waitForMessage(`to:"e2e-my-" subject:"${title}"`)).ID)).match(/\/mes-inscriptions\/([\w-]+)/)?.[1]
  expect(token, "the email carries the link to every registration").toBeTruthy()

  await page.goto(`/mes-inscriptions/${token}`)
  await expect(page).toHaveTitle(/^Toutes mes inscriptions – /)
  await expect(page.getByRole("heading", { level: 1, name: "Toutes mes inscriptions" })).toBeVisible()
  await expect(page.getByRole("heading", { level: 2, name: "Ton prochain créneau" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Indiquer une absence" })).toBeVisible()
  await expect(page.getByRole("link", { name: new RegExp(`^Voir l'événement : ${title}, .+, de 10h à 12h$`) }).first()).toBeVisible()
  const calendar = page.getByRole("region", { name: "Mon calendrier" })
  await expect(calendar.getByText(/^Abonne ton agenda à tous tes créneaux confirmés chez /)).toBeVisible()
  await expect(calendar.getByText(/^Tu t'es déjà abonné au calendrier d'un seul événement \?/)).toBeVisible()
  await expect(calendar.getByRole("link", { name: "Télécharger tout mon planning (fichier pour agenda)" })).toBeVisible()
  expect(await seriousViolations(page)).toEqual([])

  const away = page.getByRole("region", { name: "Tes absences" })
  const open = away.getByRole("button", { name: "Indiquer une absence" })
  await waitForHydration(open)
  await open.click()
  await expect(away.getByLabel("Du", { exact: true })).toBeFocused()
  await away.getByLabel("Du", { exact: true }).fill(event.date)
  await away.getByLabel("Au", { exact: true }).fill(event.date)
  await away.getByRole("button", { name: "Voir ce qui sera annulé" }).click()
  await expect(away.getByRole("heading", { level: 3, name: "Inscriptions qui seront annulées (1)" })).toBeFocused()
  await away.getByRole("button", { name: "Modifier les dates" }).click()
  await away.getByRole("button", { name: "Fermer" }).click()

  const cancel = page.getByRole("button", { name: /^Annuler le créneau Bar/ })
  await waitForHydration(cancel)
  await cancel.click()
  await page.getByRole("button", { name: "Oui, annuler" }).click()
  await expect(page.getByRole("heading", { level: 2, name: "Aucun créneau à venir" })).toBeFocused()
  await expect(page.getByRole("link", { name: "Voir les événements" })).toBeVisible()
  // A text the page was not given is reported in the console.
  expect(errors.filter((e) => /MISSING_MESSAGE|IntlError/.test(e))).toEqual([])
})

test("a link that does not work", async ({ page }) => {
  const errors: string[] = []
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()) })
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() })
  await page.goto("/mes-inscriptions/e2e-no-such-link-648")
  await expect(page).toHaveTitle(/^Ce lien ne fonctionne pas/)
  await expect(page.getByRole("heading", { level: 1, name: "Ce lien ne fonctionne pas" })).toBeVisible()
  await expect(page.getByText("Ce lien est invalide ou a été remplacé par un nouveau.")).toBeVisible()
  await expect(page.getByRole("link", { name: "Retour à l'accueil" })).toBeVisible()
  const request = page.getByRole("button", { name: "Recevoir mon lien par email" })
  await waitForHydration(request)
  await request.click()
  await expect(page.getByRole("textbox", { name: /^Adresse email utilisée pour t'inscrire/ })).toBeFocused()
  await expect(page.getByText("Indique l'adresse email utilisée pour t'inscrire.")).toBeVisible()
  expect(errors.filter((e) => /MISSING_MESSAGE|IntlError/.test(e))).toEqual([])
})
