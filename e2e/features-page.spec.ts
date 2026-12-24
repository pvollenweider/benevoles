// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { test, expect } from "@playwright/test"

/**
 * /fonctionnalites, the decision page laid out from FEATURES.md (src/lib/features-page.ts): the
 * promise, the email request at the top and at the bottom, « Sur cette page » leading to every
 * section, the three steps, no horizontal scroll on a phone. The stills and players need
 * VIDEO_MEDIA_BASE_URL (unset in the default e2e environment): with it, every still has its alt
 * text and loads; without it, there is none, never a broken image. The axe scan of the page is in
 * e2e/accessibility.spec.ts.
 */
const withMedia = Boolean(process.env.VIDEO_MEDIA_BASE_URL)

test("opens with the promise and leads to the sign-up page, at the top and at the bottom", async ({ page }) => {
  await page.goto("/fonctionnalites")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Le planning de vos bénévoles, simplement")
  const requests = page.getByRole("link", { name: /^Demander un espace/ })
  await expect(requests).toHaveCount(2)
  for (const href of await requests.evaluateAll((links) => links.map((a) => a.getAttribute("href")))) {
    // #810: the self-service sign-up page, no longer an email.
    expect(href).toBe("/inscription")
  }
  await expect(page.getByText(/^benevol\.app est un logiciel libre et gratuit pour organiser le planning des bénévoles/)).toBeVisible()
  await expect(page.getByText(/Le service est hébergé en France/)).toBeVisible()
})

test("« Sur cette page » leads to every section, and « Comment ça marche » has three steps", async ({ page }) => {
  await page.goto("/fonctionnalites")
  const toc = page.getByRole("navigation", { name: "Sur cette page" })
  // The section links, in the list; the sentence under it leads to the complete list, another page.
  const links = toc.getByRole("list").getByRole("link")
  expect(await links.count()).toBeGreaterThan(10)
  await expect(toc.getByRole("link", { name: "Toutes les fonctionnalités, une par ligne" })).toHaveAttribute("href", "/fonctionnalites/toutes")
  for (const href of await links.evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
    await expect(page.locator(`h2${href}`), href).toHaveCount(1)
  }
  await toc.getByRole("link", { name: "Comment ça marche" }).click()
  await expect(page).toHaveURL(/#comment-ca-marche$/)
  // Sections are plain <section>s (not region landmarks): the steps are the list that follows the heading.
  const steps = page.locator("section:has(h2#comment-ca-marche) ol > li")
  // Three numbered steps, then the « Ensuite » box (« Vous voyez où il manque du monde »).
  await expect(steps).toHaveCount(4)
  await expect(steps.first().getByRole("heading", { level: 3 })).toHaveText(/Étape 1 : (1\.\s*)?Préparez le planning/)
  await expect(steps.last().getByRole("heading", { level: 3 })).toHaveText(/Ensuite : Vous voyez où il manque du monde/)
})

test("speaks to a volunteer who lands here: open the link received by email", async ({ page }) => {
  await page.goto("/fonctionnalites")
  await expect(page.getByText(/Bénévole\s\?/)).toBeVisible()
  await expect(page.getByRole("link", { name: "Le recevoir à nouveau" })).toHaveAttribute("href", "/doc/lien-personnel")
})

test("stills: each one has its alt text and loads, or there is none", async ({ page }) => {
  await page.goto("/fonctionnalites", { waitUntil: "networkidle" })
  const images = page.locator("main img")
  if (!withMedia) {
    await expect(images).toHaveCount(0)
    return
  }
  expect(await images.count()).toBeGreaterThanOrEqual(7)
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded()
    expect((await image.getAttribute("alt"))?.length).toBeGreaterThan(20)
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
  }
})

test("fits a 375 px phone without horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto("/fonctionnalites")
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(overflow).toBe(0)
})

test("the complete list opens from « Sur cette page », in the site frame, and its filters narrow it", async ({ page }) => {
  await page.goto("/fonctionnalites")
  await page.getByRole("navigation", { name: "Sur cette page" }).getByRole("link", { name: "Toutes les fonctionnalités, une par ligne" }).click()
  await expect(page).toHaveURL(/\/fonctionnalites\/toutes$/)
  await expect(page.getByRole("heading", { level: 1, name: "Toutes les fonctionnalités" })).toBeVisible()
  await expect(page.getByRole("banner")).toBeVisible()
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Toutes les fonctionnalités" })).toHaveAttribute("href", "/fonctionnalites/toutes")
  const main = page.getByRole("main")
  const all = await main.getByRole("row").count()
  expect(all).toBeGreaterThan(250)
  await page.getByLabel("Statut").selectOption("Bêta")
  await expect(main.getByText(/^\d+ fonctionnalités sur \d+$/)).toBeVisible()
  expect(await main.getByRole("row").count()).toBeLessThan(all)
  await page.getByRole("button", { name: "Retirer le filtre Bêta" }).click()
  await expect(page.getByLabel("Statut")).toBeFocused()
  // A word no row has, found in the guide the rows point at (« absence » now names rows, #1923).
  await page.getByLabel("Chercher un mot").fill("vacances")
  await expect(main.getByText(/dont la fiche contient « vacances »/).first()).toBeVisible()
  await page.getByLabel("Chercher un mot").fill("zzzz")
  await expect(main.getByText("Aucune fonctionnalité ne correspond à ces critères.")).toBeVisible()
  await main.getByRole("button", { name: "Tout afficher" }).last().click()
  await expect(page.getByLabel("Chercher un mot")).toBeFocused()
  expect(await main.getByRole("row").count()).toBe(all)
})
