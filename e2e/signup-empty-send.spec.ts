import { test, expect } from "@playwright/test"
import { createPublicEvent, randomIp } from "./helpers/public-signup"

// #1719: sent with a required field empty, the form is refused by the browser itself, whose bubble
// is in the browser's language and does not name the field (VoiceOver said « Fill out this
// field », NVDA nothing). The page now says it in French under the field and ties it to the field.
// In a browser, because the refusal and the focus move are the browser's own.

test.use({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } })

test("a refused send names the field in French, under it, one field at a time", async ({ page, browser }) => {
  const event = await createPublicEvent(browser, `Fête du village ${Date.now()}`, [{ label: "Buvette", startTime: "10:00", endTime: "12:00" }])
  await page.goto(`/${event.slug}?org=default`)
  await page.getByRole("button", { name: /Buvette[^:]* : sélectionner/ }).first().click()
  await page.getByRole("button", { name: /^Continuer/ }).filter({ visible: true }).first().click()

  const firstName = page.getByLabel(/^Prénom/)
  const lastName = page.getByLabel(/^Nom/)
  const email = page.getByLabel(/^Email/)
  const submit = page.getByRole("button", { name: "Confirmer mon inscription" })

  // Everything empty: the browser focuses the first field, the page names it.
  await submit.click()
  await expect(firstName).toBeFocused()
  await expect(firstName).toHaveAccessibleDescription("Indique ton prénom.")
  await expect(firstName).toHaveAttribute("aria-invalid", "true")
  await expect(page.getByText("Indique ton prénom.")).toBeVisible()
  await expect(page.getByText("Indique ton nom.")).toHaveCount(0)

  // Typed in: the sentence goes; the next send names the next field.
  await firstName.fill("Aline")
  await expect(page.getByText("Indique ton prénom.")).toHaveCount(0)
  await submit.click()
  await expect(lastName).toBeFocused()
  await expect(lastName).toHaveAccessibleDescription("Indique ton nom.")

  // An address the browser does not take for an email: an example is given.
  await lastName.fill(`Dubois${Date.now()}`)
  await email.fill("aline")
  await submit.click()
  await expect(email).toBeFocused()
  await expect(email).toHaveAccessibleDescription("L'adresse email n'est pas valide (exemple : nom@domaine.ch).")

  // The convention box is named without the full stop that follows its button.
  await expect(page.getByRole("checkbox", { name: "J'ai lu et j'accepte la convention des bénévoles", exact: true })).toBeVisible()
})

test("an address only the server refuses is said under the field too, and can be corrected", async ({ page, browser }) => {
  const event = await createPublicEvent(browser, `Fête du port ${Date.now()}`, [{ label: "Buvette", startTime: "10:00", endTime: "12:00" }])
  await page.goto(`/${event.slug}?org=default`)
  await page.getByRole("button", { name: /Buvette[^:]* : sélectionner/ }).first().click()
  await page.getByRole("button", { name: /^Continuer/ }).filter({ visible: true }).first().click()
  await page.getByLabel(/^Prénom/).fill("Aline")
  await page.getByLabel(/^Nom/).fill(`Dubois${Date.now()}`)
  const email = page.getByLabel(/^Email/)
  // The browser accepts an address without « .ch ».
  await email.fill("aline@exemple")
  await page.getByRole("radio", { name: "Bénévole anonyme" }).check()
  for (const box of await page.getByRole("checkbox").all()) await box.check()
  const submit = page.getByRole("button", { name: "Confirmer mon inscription" })
  await submit.click()
  await expect(email).toHaveAccessibleDescription("L'adresse email n'est pas valide (exemple : nom@domaine.ch).")
  await expect(email).toBeFocused()
  await expect(email).toHaveAttribute("aria-invalid", "true")
  await expect(page.locator("#signup-failure")).toHaveCount(0)

  await email.fill(`aline.${Date.now()}@example.org`)
  await expect(email).toHaveAttribute("aria-invalid", "false")
  await submit.click()
  await page.waitForURL(/\/success/)
})
