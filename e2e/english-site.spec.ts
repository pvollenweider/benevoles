// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { test, expect, type Page } from "@playwright/test"
import { GUIDE_PATHS, SITE_PATHS } from "../src/i18n/site-paths"
import { seriousViolations } from "./helpers/axe"
import { getMessageText, waitForMessage } from "./helpers/mailpit"
import { signInSuperAdmin } from "./helpers/super-admin"

/**
 * The public site in English (#1981): closed to everyone but the super admin until they open it,
 * then every page, the links between the two languages and the request for a space. Serial: the
 * second test needs the site open, and the last step closes it again.
 */
test.describe.configure({ mode: "serial" })

const language = (page: Page) => page.locator("html").getAttribute("lang")
let admin: Page

test.beforeAll(async ({ browser }) => {
  admin = await (await browser.newContext({ locale: "fr-CH" })).newPage()
  await signInSuperAdmin(admin)
})
test.afterAll(async () => {
  await admin.request.put("/api/super-admin/english-site", { data: { open: false } })
  await admin.context().close()
})

test("is closed to visitors, and shown to the super admin only", async ({ page }) => {
  for (const path of ["/en", "/en/pricing", "/en/videos", "/en/videos/VOLUNTEER_REGISTER", "/en/videos/VOLUNTEER_REGISTER/captions.vtt"]) expect((await page.goto(path))!.status(), path).toBe(404)
  await page.goto("/tarifs")
  await expect(page.getByRole("link", { name: "English" })).toHaveCount(0)
  expect(await (await page.request.get("/sitemap.xml")).text()).not.toContain("/en/pricing")

  const preview = (await admin.goto("/en/pricing"))!
  expect([preview.status(), preview.headers()["x-robots-tag"]]).toEqual([200, "noindex"])
  await admin.goto("/super-admin/beta")
  await admin.getByRole("button", { name: "Ouvrir le site en anglais" }).click()
  await expect(admin.getByRole("button", { name: "Fermer le site en anglais" })).toBeFocused()
  expect.soft(await seriousViolations(admin), "switch").toEqual([])
})

test("has every page, readable on a phone and free of accessibility errors", async ({ browser }) => {
  test.setTimeout(240_000)
  // A browser in French: the address decides, nobody is redirected.
  const page = await (await browser.newContext({ locale: "fr-CH" })).newPage()
  for (const [french, path] of Object.entries({ ...SITE_PATHS, ...GUIDE_PATHS })) {
    const answer = (await page.goto(path))!
    expect([answer.status(), answer.headers()["x-robots-tag"]], path).toEqual([200, undefined])
    expect(await language(page), path).toBe("en")
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
    await expect(page.locator(`link[rel=alternate][hreflang=fr]`), path).toHaveAttribute("href", new RegExp(`${french === "/" ? "/?" : french}$`))
    expect.soft(await seriousViolations(page), path).toEqual([])
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 800 })
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} ${width}`).toBeLessThanOrEqual(0)
      await expect(page.getByRole("link", { name: "Français" }).first()).toBeInViewport()
    }
    await page.setViewportSize({ width: 1280, height: 800 })
  }
  await page.context().close()
})

test("leads from one language to the other, each page in its own", async ({ page }) => {
  await page.goto("/tarifs")
  await page.getByRole("banner").getByRole("link", { name: "English" }).click()
  await expect(page).toHaveURL(/\/en\/pricing$/)
  expect(await language(page)).toBe("en")
  // A page of the same language, then one that exists in French only, from the same footer.
  await page.getByRole("navigation", { name: "Useful links" }).getByRole("link", { name: "Accessibility" }).click()
  await expect(page).toHaveURL(/\/en\/accessibility$/)
  expect(await language(page)).toBe("en")
  await page.getByRole("navigation", { name: "Useful links" }).getByRole("link", { name: "Documentation" }).click()
  await expect(page).toHaveURL(/\/en\/doc$/)
  expect(await language(page)).toBe("en")
  await page.getByRole("main").getByRole("link", { name: "Event milestones", exact: true }).first().click()
  await expect(page).toHaveURL(/\/en\/doc\/event-milestones$/)
  expect(await language(page)).toBe("en")
  await page.goto("/en/features")
  await page.getByRole("link", { name: "release notes, in French" }).click()
  await expect(page).toHaveURL(/\/nouveautes$/)
  await expect.poll(() => language(page)).toBe("fr")
  // From a page without an English version, the English home.
  await page.goto("/blog")
  await page.getByRole("banner").getByRole("link", { name: "English" }).click()
  await expect(page).toHaveURL(/\/en$/)
})

test("has the videos in English: library, page, subtitles and guide", async ({ page }) => {
  await page.goto("/en/videos")
  expect(await language(page)).toBe("en")
  await expect(page.getByRole("heading", { level: 1, name: "Video library" })).toBeVisible()
  await page.getByRole("searchbox").fill("waiting list")
  await expect(page.getByRole("status").filter({ hasText: /video/ })).toBeVisible()
  expect.soft(await seriousViolations(page), "library").toEqual([])

  expect((await page.goto("/en/videos/volunteer-register-mobile"))!.status()).toBe(200)
  await expect(page).toHaveURL(/\/en\/videos\/[A-Z_]+$/)
  const id = page.url().split("/").at(-1)!
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1)
  for (const summary of await page.locator("main summary").all()) await summary.click()
  // The player and its question need VIDEO_MEDIA_BASE_URL, unset in CI: the transcript is always there.
  await expect(page.getByText("Fancy lending a hand?", { exact: false })).toBeVisible()
  expect.soft(await seriousViolations(page), "video").toEqual([])
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 })
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width}`).toBeLessThanOrEqual(0)
  }
  const captions = await page.request.get(`/en/videos/${id}/captions.vtt`)
  expect([captions.status(), captions.headers()["content-type"]]).toEqual([200, "text/vtt; charset=utf-8"])
  expect(await captions.text()).toMatch(/^WEBVTT\n\n\d\d:\d\d:\d\d\.\d{3} --> /)
  expect((await page.request.get("/en/videos/NO_SUCH_VIDEO")).status()).toBe(404)
  expect((await page.request.get("/en/videos/og-image.png")).headers()["content-type"]).toBe("image/png")

  await page.getByRole("banner").getByRole("link", { name: "Français" }).click()
  await expect(page).toHaveURL(new RegExp(`/videos/${id}$`))
  await expect.poll(() => language(page)).toBe("fr")
  expect(new URL(page.url()).pathname).toBe(`/videos/${id}`)
})

test("answers every frequent question in English", async ({ page }) => {
  await page.goto("/en/doc/organisers")
  const questions = page.getByRole("region", { name: "Frequently asked questions" })
  await expect(questions.getByRole("link", { name: "How do I reuse last year's event?", exact: true })).toBeVisible()
  await expect(questions.getByRole("link", { name: "A role is full: how can I keep the extra volunteers?", exact: true })).toBeVisible()
  await expect(questions.getByRole("link", { name: "in French" })).toHaveCount(0)
})

test("finds a guide by its words, and its French page", async ({ page }) => {
  await page.goto("/en/doc")
  const index = page.waitForResponse((answer) => answer.url().includes("/api/public/doc-index/en"))
  await page.getByRole("searchbox", { name: "Filter the guides" }).fill("waiting list")
  await index
  await expect(page.getByRole("status").filter({ hasText: "match “waiting list”" })).toBeVisible()
  await page.getByRole("main").getByRole("link", { name: "Waiting list", exact: true }).first().click()
  await expect(page).toHaveURL(/\/en\/doc\/waiting-list$/)
  await expect(page.getByRole("heading", { level: 1, name: "Waiting list" })).toBeVisible()
  await expect(page.getByRole("navigation", { name: "Documentation" }).getByRole("link", { name: "Waiting list" })).toHaveAttribute("aria-current", "page")
  await page.getByRole("link", { name: "For organisers", exact: true }).click()
  await expect(page).toHaveURL(/#for-organisers$/)
  await page.getByRole("banner").getByRole("link", { name: "Français" }).click()
  await expect(page).toHaveURL(/\/doc\/liste-d-attente$/)
  await expect.poll(() => language(page)).toBe("fr")
})

test("takes a request for a space in English, its email included", async ({ page }) => {
  const stamp = Date.now()
  const email = `e2e-english-${stamp}@example.com`
  await page.goto("/en/request-a-space")
  await page.getByLabel("Name of the association").fill(`E2E English ${stamp}`)
  await page.getByLabel("Your association and what you need").fill("An E2E test association, a fair with about twenty volunteers.")
  await page.getByLabel("Your name").fill("Camille E2E")
  await page.getByLabel("Your email address").fill("not an address")
  await page.getByRole("button", { name: "Create my space" }).click()
  await expect(page.getByLabel("Your email address")).toHaveAccessibleDescription(/Enter a valid email address/)
  await page.getByLabel("Your email address").fill(email)
  await page.waitForTimeout(3_500) // faster than a person is ignored (src/lib/signup.ts)
  await page.getByRole("button", { name: "Create my space" }).click()
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible()

  const text = await getMessageText((await waitForMessage(`to:${email}`)).ID)
  expect(text).not.toMatch(/Bonjour|Confirmez|heures/)
  const link = text.match(/\/en\/request-a-space\/confirm\?t=[^\s]+/)?.[0]
  expect(link).toBeTruthy()
  // The link works for whoever received it, even when the site is closed in between: not created here.
  await page.goto(link!)
  await expect(page.getByRole("button", { name: "Confirm and create my space" })).toBeVisible()
  expect.soft(await seriousViolations(page), "confirm").toEqual([])
})
