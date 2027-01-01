// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { test, expect, type Browser, type Page } from "@playwright/test"
import { seriousViolations } from "./helpers/axe"
import { waitForHydration } from "./helpers/hydration"
import { getMessageText, waitForMessage } from "./helpers/mailpit"
import { createPublicEvent, randomIp, type PublicEvent } from "./helpers/public-signup"
import { signInSuperAdmin } from "./helpers/super-admin"

/**
 * The application in English (#1981, beta): the operator opens the function, an owner joins the
 * beta and offers English. A volunteer reads their browser's language, changes it without losing
 * what they typed, and gets their emails in the language they signed up in. The organisation goes
 * back to French at the end, for the specs that follow.
 */

const ORG_ADMIN_EMAIL = process.env.ORG_ADMIN_EMAIL ?? "org-admin@localhost"
const ORG_ADMIN_PASSWORD = process.env.ORG_ADMIN_PASSWORD ?? "e2e-org-admin-password"
// The organisation's own host, as in production: its calls to the server say whose page it is.
const ORGANISATION = `http://default.e2e.localhost:${process.env.E2E_PORT ?? "3100"}`
const SETTINGS = "/api/admin/settings/organization"

test.describe.configure({ mode: "serial" })

let event: PublicEvent
let openBefore: string[] = []

async function ownerPage(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext({ locale: "fr-CH" })).newPage()
  await page.goto("/admin/login")
  await page.getByLabel("Email").fill(ORG_ADMIN_EMAIL)
  await page.getByLabel("Mot de passe").fill(ORG_ADMIN_PASSWORD)
  await page.getByRole("button", { name: "Se connecter" }).click()
  await expect(page).toHaveURL(/\/admin\/dashboard/)
  return page
}

/** Replaces the functions open for a trial; returns those open before. */
async function openCapabilities(browser: Browser, change: (open: string[]) => string[]): Promise<string[]> {
  const page = await browser.newPage()
  await signInSuperAdmin(page)
  const { open } = await (await page.request.get("/api/super-admin/beta-capabilities")).json()
  const res = await page.request.put("/api/super-admin/beta-capabilities", { data: { open: change(open) } })
  expect(res.ok(), await res.text()).toBeTruthy()
  await page.close()
  return open
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000)
  event = await createPublicEvent(browser, `Fête des langues ${Date.now()}`, [{ label: "Buvette", startTime: "10:00", endTime: "12:00" }])
  openBefore = await openCapabilities(browser, (open) => [...new Set([...open, "languages"])])
  const owner = await ownerPage(browser)
  const joined = await owner.request.put(`${SETTINGS}/beta`, { data: { optIn: true } })
  expect(joined.ok(), await joined.text()).toBeTruthy()
  const offered = await owner.request.patch(SETTINGS, { data: { languages: ["en"] } })
  expect(offered.ok(), await offered.text()).toBeTruthy()
  await owner.close()
})

test.afterAll(async ({ browser }) => {
  test.setTimeout(120_000)
  const owner = await ownerPage(browser)
  expect((await owner.request.patch(SETTINGS, { data: { languages: [] } })).ok()).toBeTruthy()
  expect((await owner.request.put(`${SETTINGS}/beta`, { data: { optIn: false } })).ok()).toBeTruthy()
  await owner.close()
  await openCapabilities(browser, () => openBefore)
})

test.describe("a browser set to English", () => {
  test.use({ locale: "en-GB" })

  test("signs up in English and gets the email in English", async ({ page }) => {
    test.setTimeout(90_000)
    await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() })
    await page.goto(`${ORGANISATION}/${event.slug}`)
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    expect.soft(await seriousViolations(page), "event page in English").toEqual([])
    await waitForHydration(page.locator("[data-shift-id]").first())
    await page.locator("[data-shift-id]").first().click()
    await page.getByRole("button", { name: /^Continue/ }).filter({ visible: true }).first().click()

    const email = `e2e-english-${Date.now()}@example.org`
    await page.getByLabel(/^First name/).fill("Alice")
    await page.getByLabel(/^Last name/).fill("Martin")
    await page.getByLabel(/^Email/).fill(email)
    await page.getByRole("checkbox", { name: /volunteer agreement/ }).check()
    await page.getByRole("checkbox", { name: /use my data/ }).check()
    const anonymous = page.getByRole("radio", { name: "Anonymous volunteer" })
    if (await anonymous.count()) await anonymous.check()

    // To French and back: what is typed stays, focus stays on the button, the change is said.
    await page.getByRole("button", { name: "Français" }).click()
    await expect(page.locator("html")).toHaveAttribute("lang", "fr")
    await expect(page.getByLabel(/^Prénom/)).toHaveValue("Alice")
    await expect(page.getByRole("checkbox", { name: /convention des bénévoles/ })).toBeChecked()
    await expect(page.getByRole("status").filter({ hasText: "La page est maintenant en français." })).toBeAttached()
    await expect(page.getByRole("button", { name: "English" })).toBeFocused()
    await page.getByRole("button", { name: "English" }).click()
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(page.getByLabel(/^First name/)).toHaveValue("Alice")

    await page.getByRole("button", { name: "Confirm my sign-up" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign-up request received")
    const mail = await waitForMessage(`to:"${email}"`)
    // Without the addresses, which are in French.
    const text = (await getMessageText(mail.ID)).replace(/https?:\S+/g, "")
    expect(text).toContain("Alice")
    expect(text).not.toMatch(/inscription|créneau|bénévole|Bonjour/)
  })
})

test.describe("a browser set to another language", () => {
  test.use({ locale: "de-CH" })

  test("is offered both languages at the top, until one is chosen", async ({ page }) => {
    await page.goto(`${ORGANISATION}/${event.slug}`)
    await expect(page.locator("html")).toHaveAttribute("lang", "fr")
    const offer = page.getByRole("navigation", { name: "Langue / Language" })
    await offer.getByRole("button", { name: "English" }).click()
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(offer).toHaveCount(0)
    await expect(page.getByRole("status").filter({ hasText: "The page is now in English." }).first()).toBeAttached()
    await expect(page.locator("main")).toBeFocused()
    await page.reload()
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
  })
})

test.describe("a browser set to French", () => {
  test.use({ locale: "fr-CH" })

  test("reads an event fixed in English, then its own page, and chooses French for the emails too", async ({ page, browser }) => {
    test.setTimeout(120_000)
    const owner = await ownerPage(browser)
    const fix = (language: string | null) => owner.request.patch(`/api/admin/events/${event.eventId}`, { data: { language } })
    expect((await fix("en")).ok()).toBeTruthy()
    try {
      await owner.goto(`/admin/events/${event.eventId}/edit`)
      await expect(owner.getByRole("combobox", { name: "Langue affichée d'abord" })).toHaveValue("en")
      expect.soft(await seriousViolations(owner), "event information page").toEqual([])

      await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() })
      await page.goto(`${ORGANISATION}/${event.slug}`)
      await expect(page.locator("html")).toHaveAttribute("lang", "en")
      await expect(page.getByRole("navigation", { name: "Langue / Language" })).toBeVisible()
      await waitForHydration(page.locator("[data-shift-id]").first())
      await page.locator("[data-shift-id]").first().click()
      await page.getByRole("button", { name: /^Continue/ }).filter({ visible: true }).first().click()
      const email = `e2e-fixed-${Date.now()}@example.org`
      await page.getByLabel(/^First name/).fill("Alice")
      await page.getByLabel(/^Last name/).fill("Martin")
      await page.getByLabel(/^Email/).fill(email)
      await page.getByRole("checkbox", { name: /volunteer agreement/ }).check()
      await page.getByRole("checkbox", { name: /use my data/ }).check()
      const anonymous = page.getByRole("radio", { name: "Anonymous volunteer" })
      if (await anonymous.count()) await anonymous.check()
      await page.getByRole("button", { name: "Confirm my sign-up" }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign-up request received")

      // The email and the page it leads to are in the language of the sign-up, not of the browser.
      const text = await getMessageText((await waitForMessage(`to:"${email}"`)).ID)
      expect(text.replace(/https?:\S+/g, "")).not.toMatch(/inscription|créneau|bénévole|Bonjour/)
      const link = /\/(?:my|mes-inscriptions)\/[A-Za-z0-9_-]+/.exec(text)?.[0]
      expect(link).toBeTruthy()
      await page.goto(`${ORGANISATION}${link}`)
      await expect(page.locator("html")).toHaveAttribute("lang", "en")
      const kept = page.waitForResponse((r) => r.url().endsWith("/language") && r.request().method() === "PUT")
      await page.getByRole("button", { name: "Français" }).first().click()
      expect((await kept).status()).toBe(200)
      await expect(page.locator("html")).toHaveAttribute("lang", "fr")
      // On another device, with nothing chosen there: the language kept for the person.
      const other = await (await browser.newContext({ locale: "en-GB" })).newPage()
      await other.goto(`${ORGANISATION}${link}`)
      await expect(other.locator("html")).toHaveAttribute("lang", "fr")
      await other.close()
    } finally {
      expect((await fix(null)).ok()).toBeTruthy()
      await owner.close()
    }
  })

  for (const path of ["/admin/login", "/admin/forgot-password", "/admin/reset-password", "/admin/accept-invite"]) {
    test(`changes language on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await page.goto(path)
      await expect(page.locator("html")).toHaveAttribute("lang", "fr")
      await page.getByRole("button", { name: "English" }).click()
      await expect(page.locator("html")).toHaveAttribute("lang", "en")
      await expect(page.getByRole("button", { name: "Français" })).toBeFocused()
      expect.soft(await seriousViolations(page), path).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    })
  }
})

test("an organiser chooses English in their account, and goes back", async ({ browser }) => {
  test.setTimeout(90_000)
  const page = await ownerPage(browser)
  await page.goto("/admin/account")
  await page.getByLabel("Langue de l'espace d'organisation et de vos emails").selectOption({ label: "English" })
  await page.locator("form", { has: page.getByLabel("Langue de l'espace d'organisation et de vos emails") }).getByRole("button", { name: "Enregistrer" }).click()
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await page.goto("/admin/dashboard")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dashboard")
  expect.soft(await seriousViolations(page), "dashboard in English").toEqual([])
  // The account wins over the language this browser keeps for the volunteers' pages.
  await page.context().addCookies([{ name: "locale", value: "fr", url: page.url() }])
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  // Back to automatic: the browser's language, at once.
  // Another device of the same person, still in the session of its sign-in: its next page follows.
  const other = await ownerPage(browser)
  await other.goto("/admin/dashboard")
  await expect(other.locator("html")).toHaveAttribute("lang", "en")
  const back = await page.request.patch("/api/admin/account/language", { data: { language: null } })
  expect(back.ok(), await back.text()).toBeTruthy()
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("lang", "fr")
  await other.goto("/admin/account")
  await expect(other.locator("html")).toHaveAttribute("lang", "fr")
  await other.close()
  await page.close()
})
