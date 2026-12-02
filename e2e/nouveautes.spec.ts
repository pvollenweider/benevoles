// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { test, expect, type Page } from "@playwright/test"
import { seriousViolations } from "./helpers/axe"

/**
 * /nouveautes (#757): the released versions of CHANGELOG.md, one at a time (the latest at
 * /nouveautes, another at /nouveautes?version=X), each under its anchored heading with its date;
 * never [Unreleased] nor the operators' sections; a list to choose a version, the links to the next
 * and the previous one, and « Toutes les versions »; reached from the public footer and from /doc;
 * no serious axe violation, light or dark, and no horizontal scroll on a 320 px phone. Canonical,
 * social card and structured data: e2e/seo.spec.ts.
 */

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const versionUrl = (v: string) => new RegExp(`/nouveautes\\?version=${escape(encodeURIComponent(v))}$`)

/** The versions of « Toutes les versions », newest first, read from the page. */
async function allVersions(page: Page): Promise<string[]> {
  const items = page.getByRole("navigation", { name: "Toutes les versions" }).getByRole("listitem")
  return items.evaluateAll((lis) => lis.map((li) => /Version (\S+?),/.exec(li.textContent ?? "")![1]))
}

test("shows the latest version by default, under its anchored heading and its date", async ({ page }) => {
  await page.goto("/nouveautes")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nouveautés")
  await expect(page).toHaveTitle("Nouveautés, version par version | benevol.app")

  const versions = await allVersions(page)
  expect(versions.length).toBeGreaterThan(10)

  // One version only: one <h2 id=version> and one date, the newest.
  const headings = page.getByRole("main").locator("section h2")
  await expect(headings).toHaveCount(1)
  await expect(headings).toHaveText(`Version ${versions[0]}`)
  await expect(headings).toHaveAttribute("id", versions[0])
  await expect(page.getByRole("main").locator("section time")).toHaveCount(1)

  // The list of every version marks the current one and links to the others' pages.
  const toc = page.getByRole("navigation", { name: "Toutes les versions" })
  await expect(toc.getByRole("link")).toHaveCount(versions.length - 1)
  await expect(toc.locator('[aria-current="page"]')).toHaveText(`Version ${versions[0]}`)
  const hrefs = await toc.getByRole("link").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))
  for (const href of hrefs) expect(href).toMatch(/^\/nouveautes\?version=/)
})

test("opens another version from the list of all versions, with its own title, and goes back", async ({ page }) => {
  await page.goto("/nouveautes")
  const versions = await allVersions(page)
  const older = versions[3]
  await page.getByRole("navigation", { name: "Toutes les versions" }).getByRole("link", { name: `Version ${older}`, exact: true }).click()
  await expect(page).toHaveURL(versionUrl(older))
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${older}`)
  await expect(page).toHaveTitle(new RegExp(`version ${escape(older)}`))
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", versionUrl(older))

  await page.goBack()
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${versions[0]}`)
  await expect(page.getByLabel("Choisir une version")).toHaveValue(versions[0])
})

test("the list shows the version of the page and a choice made in it opens that version", async ({ page }) => {
  await page.goto("/nouveautes")
  const versions = await allVersions(page)
  const select = page.getByLabel("Choisir une version")
  await expect(select).toHaveValue(versions[0])
  // Said before the choice (WCAG 3.2.2), in the text the list is described by.
  await expect(select).toHaveAccessibleDescription(/Au clavier, validez avec Entrée/)
  // Every option names its version, then its date, apart.
  await expect(select.locator("option").first()).toHaveText(new RegExp(`^Version ${escape(versions[0])}\\s+\\(.+\\)$`))

  await select.selectOption(versions[2])
  await expect(page).toHaveURL(versionUrl(versions[2]))
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${versions[2]}`)
  await expect(page.getByLabel("Choisir une version")).toHaveValue(versions[2])
})

// WCAG 3.2.2 and 2.4.3: a key press that changes the value of the closed list (an arrow, a typed
// letter) does not change the page; Enter does, and the focus stays on the list.
test("by keyboard, the arrows and a typed letter change nothing on the page, Enter opens the version, the focus stays", async ({ page }) => {
  await page.goto("/nouveautes")
  const versions = await allVersions(page)
  const select = page.getByLabel("Choisir une version")
  await select.focus()
  await page.keyboard.press("ArrowDown")
  await expect(select).toHaveValue(versions[1])
  await page.keyboard.press("v")
  await expect(page).toHaveURL(/\/nouveautes$/)
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${versions[0]}`)

  await page.keyboard.press("ArrowDown")
  const chosen = await select.inputValue()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(versionUrl(chosen))
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${chosen}`)
  await expect(page.getByLabel("Choisir une version")).toBeFocused()
})

test("links to the next and the previous version", async ({ page }) => {
  await page.goto("/nouveautes")
  const versions = await allVersions(page)
  const nav = page.getByRole("navigation", { name: "Autres versions" })
  // The latest has no newer one.
  await expect(nav.getByRole("link", { name: /Version plus récente/ })).toHaveCount(0)
  await nav.getByRole("link", { name: /Version plus ancienne/ }).click()
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${versions[1]}`)
  await page.getByRole("navigation", { name: "Autres versions" }).getByRole("link", { name: /Version plus récente/ }).click()
  await expect(page).toHaveURL(/\/nouveautes$/)
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${versions[0]}`)
})

test("an unknown version is a 404, an empty one is the latest", async ({ page }) => {
  const missing = await page.goto("/nouveautes?version=0.0.0")
  expect(missing!.status()).toBe(404)
  const empty = await page.goto("/nouveautes?version=")
  expect(empty!.status()).toBe(200)
  await expect(page.getByRole("main").locator("section h2")).toHaveCount(1)
})

test("an old link to a version's anchor opens the page of that version", async ({ page }) => {
  await page.goto("/nouveautes")
  const versions = await allVersions(page)
  const older = versions[4]
  // A link from elsewhere: the page is loaded with the anchor. (Going from /nouveautes to
  // /nouveautes#X would only change the anchor, which does not load the page again.)
  await page.goto("about:blank")
  await page.goto(`/nouveautes#${older}`)
  await expect(page).toHaveURL(new RegExp(`/nouveautes\\?version=${escape(encodeURIComponent(older))}#`))
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${older}`)
})

test("an anchor to a version followed from the page itself opens that version too", async ({ page }) => {
  await page.goto("/nouveautes")
  const versions = await allVersions(page)
  const older = versions[5]
  // Only the anchor changes: no new page load, the page listens to it.
  await page.evaluate((v) => { window.location.hash = v }, older)
  await expect(page).toHaveURL(new RegExp(`/nouveautes\\?version=${escape(encodeURIComponent(older))}#`))
  await expect(page.getByRole("main").locator("section h2")).toHaveText(`Version ${older}`)
})

test("shows the public sections only, never [Unreleased], and links to site pages rather than files", async ({ page }) => {
  await page.goto("/nouveautes")
  const main = page.getByRole("main")
  await expect(main.getByRole("heading", { level: 3, name: /^(Ajouté|Modifié|Corrigé|En bref)/ }).first()).toBeVisible()
  await expect(main).not.toContainText("Unreleased")
  // Every section is a public one: « Mise à jour depuis … », « Infrastructure »... stay on GitHub.
  const sections = await main.locator("section h3").allTextContents()
  expect(sections.length).toBeGreaterThan(0)
  for (const title of sections) expect(title).toMatch(/^(En bref|Ajouté|Modifié|Amélioré|Corrigé|Corrections notables|Supprimé|Sécurité|Accessibilité|Fonctionnalités)( |$)/)
  // Every link leads to a page of the site or to a full URL: never a relative file, a 404 here.
  const hrefs = await main.getByRole("link").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""))
  for (const href of hrefs) expect(href).toMatch(/^(\/|#|https:\/\/|mailto:)/)
  await expect(main.getByRole("link", { name: "journal complet des versions sur GitHub" })).toHaveAttribute("href", /github\.com\/pvollenweider\/benevoles\/blob\/main\/CHANGELOG\.md$/)
})

test("is reached from the public footer and from the documentation", async ({ page }) => {
  await page.goto("/doc")
  await expect(page.getByRole("main").getByRole("link", { name: "nouveautés" })).toHaveAttribute("href", "/nouveautes")
  await page.getByRole("navigation", { name: "Liens utiles" }).getByRole("link", { name: "Nouveautés" }).click()
  await expect(page).toHaveURL(/\/nouveautes$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nouveautés")
})

test("has no serious accessibility violation, light theme", async ({ page }) => {
  await page.goto("/nouveautes")
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  expect(await seriousViolations(page)).toEqual([])
})

test.describe("on a phone, in dark mode", () => {
  test.use({ viewport: { width: 320, height: 640 }, colorScheme: "dark" })

  test("has no serious accessibility violation and no horizontal scroll", async ({ page }) => {
    await page.goto("/nouveautes")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await expect(page.locator("[data-theme-scope]")).toHaveClass(/\bdark\b/)
    expect(await seriousViolations(page)).toEqual([])
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBe(0)
  })
})

test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // 16 px text like /fonctionnalites and the documentation, the article as wide as its 65ch
  // measure, and the two columns of « Toutes les versions » starting level (a list item margin was
  // dropped at the top of the second column only, which started about 7 px higher).
  test("sets the text in 16 px, the article at its 65ch measure, both version columns level", async ({ page }) => {
    await page.goto("/nouveautes")
    const metrics = await page.evaluate(() => {
      const article = document.querySelector("main article")!
      const p = article.querySelector("p")!
      const probe = document.createElement("span")
      probe.style.cssText = "position:absolute;visibility:hidden;width:65ch"
      p.appendChild(probe)
      const ch65 = probe.getBoundingClientRect().width
      probe.remove()
      return { fontSize: parseFloat(getComputedStyle(p).fontSize), articleWidth: article.getBoundingClientRect().width, ch65 }
    })
    expect(metrics.fontSize).toBe(16)
    expect(Math.abs(metrics.articleWidth - metrics.ch65)).toBeLessThan(2)

    const tops = await page.getByRole("navigation", { name: "Toutes les versions" }).locator("li").evaluateAll((lis) => {
      const byColumn = new Map<number, number>()
      for (const li of lis) {
        const r = li.getBoundingClientRect()
        const left = Math.round(r.left)
        byColumn.set(left, Math.min(byColumn.get(left) ?? Infinity, r.top))
      }
      return [...byColumn.values()]
    })
    expect(tops.length).toBe(2)
    expect(Math.abs(tops[0] - tops[1])).toBeLessThan(1)
  })
})
