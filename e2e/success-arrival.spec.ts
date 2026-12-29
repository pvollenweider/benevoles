import { test, expect } from "@playwright/test"
import { createPublicEvent, randomIp } from "./helpers/public-signup"
import { textsOutsideCatalogue, showInPseudoLocale } from "./helpers/pseudo-locale"
import { chooseAnonymous } from "./helpers/visibility"

// #1707: the confirmation page is reached without a full page load. Read by VoiceOver, the arrival
// said only the site's name: the tab title stayed the site's, and focus stayed on the body. The
// title is checked here, in a browser, because Next.js writes it after the page has mounted.

test.use({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } })

test("after the sign-up, the tab title and the focused heading say the outcome", async ({ page, browser }) => {
  const event = await createPublicEvent(browser, `Fête du village ${Date.now()}`, [{ label: "Buvette", startTime: "10:00", endTime: "12:00" }])
  await page.goto(`/${event.slug}?org=default`)
  await page.getByRole("button", { name: /Buvette[^:]* : sélectionner/ }).first().click()
  await page.getByRole("button", { name: /^Continuer/ }).filter({ visible: true }).first().click()
  const stamp = `${Date.now()}`
  await page.getByLabel(/^Prénom/).fill("Aline")
  await page.getByLabel(/^Nom/).fill(`Dubois${stamp}`)
  await page.getByLabel(/^Email/).fill(`aline.dubois.${stamp}@example.org`)
  await page.getByRole("checkbox", { name: /convention des bénévoles/ }).check()
  await page.getByRole("checkbox", { name: /utilise mes données/ }).check()
  await chooseAnonymous(page)
  await page.getByRole("button", { name: "Confirmer mon inscription" }).click()

  const heading = page.getByRole("heading", { level: 1 })
  await expect(heading).toHaveText("Demande d'inscription reçue")
  await expect(heading).toBeFocused()
  await expect(page).toHaveTitle(/^Demande d'inscription reçue — /)

  // Opened directly (a reload): the same title and the same focus.
  await page.reload()
  await expect(page).toHaveTitle(/^Demande d'inscription reçue — /)
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
})

// Every state of the page is covered without a browser by src/i18n/__tests__/signup-success.react.test.tsx.
test("in the pseudo-language, every text comes from the catalogue, in the frame too (#648)", async ({ page, browser }) => {
  const event = await createPublicEvent(browser, `Fête du village ${Date.now()}`, [{ label: "Buvette", startTime: "10:00", endTime: "12:00" }])
  const url = `/${event.slug}/success?org=default`
  await page.goto(url)
  await expect(page.locator("html")).toHaveAttribute("lang", "fr")
  await showInPseudoLocale(page, page.url())
  for (const [query, heading] of [
    ["", "[Demande d'inscription reçue]"],
    ["&embed=1&confirm=1&held=1&waiting=1", "[Vérifie tes emails]"],
    ["&token=e2e-unknown&waitlist=1", "[Tu es sur la liste d'attente !]"],
  ]) {
    await page.goto(`${url}${query}`)
    await expect(page.locator("html"), query).toHaveAttribute("lang", "fr-x-pseudo")
    await expect(page.getByRole("heading", { level: 1, name: heading }), query).toBeFocused()
    expect(await textsOutsideCatalogue(page, ["benevol.app v", "benevol.app", "Bénévoles"]), query).toEqual([])
  }
})
