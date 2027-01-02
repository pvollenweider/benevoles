import { afterEach, describe, it, expect } from "vitest"
import { existsSync, globSync, readFileSync } from "node:fs"
import { inLanguage } from "../language-scope"
import { keepPublishedLanguages } from "../published-languages"
import { GUIDE_PATHS, SITE_PATHS, englishPathOf, isEnglishSitePath, otherLanguageHref, siteHref, siteLanguage } from "../site-paths"
import { apexSitemap, publicPage, publicPageMetadata } from "@/lib/doc-pages"
import { loadDocUnits } from "@/lib/doc-units"
import { docUnitHref } from "@/lib/doc-href"
import { loadGuides } from "@/lib/guides"
import { isEnglishGuide } from "../guide-paths"
import { ENGLISH_PAGES } from "@/lib/english-pages"
import { landingMetadata, LANDING_FAQ_ENGLISH, LANDING_FAQ_SOURCE } from "@/lib/landing-seo"
import { metaLengthProblems } from "@/lib/meta-length"
import { docUnitHeadingIds, headingIdsOf, renderFaqSource, renderFeaturesPage, renderPublicSource } from "@/lib/public-content"
import { pageTitle } from "@/lib/seo-metadata"
import { RETENTION } from "@/lib/retention"
import { publicPageJsonLd } from "@/lib/structured-data"
import { LEGAL_VALUES, withLegalValues } from "@/components/public/EnglishLegalPage"

const BASE = "https://www.benevol.app"
const english = <T,>(fn: () => T) => inLanguage("en", fn)
afterEach(() => keepPublishedLanguages([]))
const pages = Object.entries(SITE_PATHS).filter(([french]) => french !== "/")
const routeOf = (path: string) => `src/app${path === "/" ? "" : path}/page.tsx`

describe("the addresses of the site in English", () => {
  it("each have a route, and every route of src/app/en is one of them", () => {
    for (const [french, path] of Object.entries(SITE_PATHS)) for (const p of [french, path]) expect(existsSync(routeOf(p)), p).toBe(true)
    const routes = globSync("src/app/en/**/page.tsx").map((f) => f.replace(/^src\/app/, "").replace(/\/page\.tsx$/, ""))
    expect(routes.toSorted()).toEqual([...Object.values(SITE_PATHS), "/en/request-a-space/confirm", "/en/doc/[slug]", "/en/videos", "/en/videos/[id]"].toSorted())
  })
  it("lead to the same page in the other language, or to a home, never nowhere", () => {
    for (const [french, path] of Object.entries(SITE_PATHS)) expect([otherLanguageHref(french), otherLanguageHref(path)]).toEqual([path, french])
    expect([otherLanguageHref("/blog/un-article"), otherLanguageHref("/en/unknown")]).toEqual(["/en", "/"])
    expect([isEnglishSitePath("/en"), isEnglishSitePath("/entraide")]).toEqual([true, false])
  })
  it("keep the anchor of a link, and leave a page in French only as it is", () => {
    expect(siteHref("/tarifs?a=1#b", "en")).toBe("/en/pricing?a=1#b")
    expect([siteHref("/blog", "en"), siteHref("/tarifs", "fr"), siteHref("https://a.example/tarifs", "en")]).toEqual(["/blog", "/tarifs", "https://a.example/tarifs"])
  })
})

describe("a page in English", () => {
  it("has its own title, description and text for every address but the home", () => {
    expect(Object.keys(ENGLISH_PAGES).toSorted()).toEqual(pages.map(([french]) => french).toSorted())
    for (const [french, path] of pages) {
      const page = publicPage(french, "en")
      expect(page.path).toBe(path)
      expect(metaLengthProblems(pageTitle(page.metaTitle), page.metaDescription), french).toEqual([])
      if (page.source) expect(existsSync(page.source), page.source).toBe(true)
      expect(JSON.stringify(page)).not.toMatch(/\{site\}|[éèàùê«»]/)
    }
  })
  it("names its two addresses once the site is open, and its own canonical always", () => {
    const meta = () => english(() => publicPageMetadata("/tarifs", BASE)).alternates
    expect(meta()).toMatchObject({ canonical: `${BASE}/en/pricing` })
    expect(meta()?.languages).toBeUndefined()
    keepPublishedLanguages(["en"])
    const languages = { fr: `${BASE}/tarifs`, en: `${BASE}/en/pricing`, "x-default": `${BASE}/tarifs` }
    expect(meta()).toMatchObject({ canonical: `${BASE}/en/pricing`, languages })
    expect(publicPageMetadata("/tarifs", BASE).alternates).toMatchObject({ canonical: `${BASE}/tarifs`, languages })
    expect(publicPageMetadata("/blog", BASE).alternates?.languages).toBeUndefined()
    expect(english(() => landingMetadata(BASE)).alternates).toMatchObject({ canonical: `${BASE}/en`, languages: { en: `${BASE}/en`, "x-default": `${BASE}/` } })
  })
  it("is in the sitemap once the site is open only", () => {
    const urls = () => apexSitemap(BASE, () => null, loadDocUnits()).map((e) => e.url).filter((url) => isEnglishSitePath(new URL(url).pathname))
    expect(urls()).toEqual([])
    keepPublishedLanguages(["en"])
    expect(urls().toSorted()).toEqual([...Object.values(SITE_PATHS), ...Object.values(GUIDE_PATHS)].map((p) => `${BASE}${p}`).toSorted())
  })
  it("says its language and its address in its structured data", () => {
    const data = JSON.stringify(english(() => publicPageJsonLd("/tarifs", BASE)))
    expect(data).toContain('"inLanguage":"en"')
    expect(data).toContain(`${BASE}/en/pricing`)
    expect(data).not.toMatch(/"inLanguage":"fr"|Accueil/)
  })
})

describe("the texts of content/en", () => {
  // The guides have their own checks (english-guides.test.ts).
  const sources = globSync("content/en/**/*.md").filter((f) => !f.startsWith("content/en/guide/"))
  it("have the same sections as the French ones, so that each keeps its drawing", () => {
    for (const path of ["/fonctionnalites", "/tarifs"]) {
      const [fr, en] = [publicPage(path, "fr"), publicPage(path, "en")].map((p) => renderFeaturesPage(null, p.source!, p.title).sections)
      expect(en.length, path).toBe(fr.length)
      expect(en.map((s) => s.steps?.length ?? 0), path).toEqual(fr.map((s) => s.steps?.length ?? 0))
      expect(en.map((s) => s.actions.length), path).toEqual(fr.map((s) => s.actions.length))
      expect(en.map((s) => s.faq?.length ?? 0), path).toEqual(fr.map((s) => s.faq?.length ?? 0))
    }
    expect(renderFaqSource(LANDING_FAQ_ENGLISH)).toHaveLength(renderFaqSource(LANDING_FAQ_SOURCE).length)
    for (const path of ["/accessibilite", "/legal/sous-traitance", "/legal/sous-traitants"]) {
      const count = (locale: string) => headingIdsOf(renderPublicSource(publicPage(path, locale).source!, "").html).length
      expect(count("en"), path).toBe(count("fr"))
    }
  })
  it("link to pages and sections that exist, in English when the page has an English address", () => {
    const units = [...loadDocUnits(), ...loadGuides("en").filter((u) => isEnglishGuide(u.slug))]
    const problems: string[] = []
    for (const source of sources) {
      for (const [, href] of readFileSync(source, "utf8").matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|mailto:)/.test(href)) continue
        const [path, anchor] = href.split("#")
        if (englishPathOf(path) && !/prevails/.test(readFileSync(source, "utf8").split("\n").find((l) => l.includes(`](${href})`))!)) problems.push(`${source}: ${href} exists in English`)
        const unit = units.find((u) => path === docUnitHref(u.slug))
        if (path && !unit && !existsSync(routeOf(path)) && !path.startsWith("/en/videos/")) problems.push(`${source}: ${href}`)
        if (!anchor) continue
        const target = !unit && path && isEnglishSitePath(path) ? publicPage(Object.keys(SITE_PATHS).find((f) => SITE_PATHS[f] === path)!, "en").source! : source
        const ids = unit ? docUnitHeadingIds(unit) : headingIdsOf(renderPublicSource(target, "").html)
        if (!ids.includes(anchor)) problems.push(`${source}: ${href} has no such section`)
      }
    }
    expect(problems).toEqual([])
  })
  it("say that the French text prevails on the legal pages", () => {
    for (const source of globSync("content/en/legal/*.md")) expect(readFileSync(source, "utf8").slice(0, 400), source).toContain("prevails")
  })
  it("have the same version date as the French text", () => {
    const months = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
    const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    for (const [fr, en] of [["src/app/legal/privacy/page.tsx", "PRIVACY"], ["src/app/legal/terms/page.tsx", "TERMS"], ["content/legal/ACCORD-SOUS-TRAITANCE.md", "DATA-PROCESSING-AGREEMENT"], ["content/legal/SOUS-TRAITANTS.md", "SUB-PROCESSORS"]]) {
      const [, day, month, year] = readFileSync(fr, "utf8").match(/(?:mise à jour : |Version du )(\d+) (\S+) (\d{4})/)!
      expect(readFileSync(`content/en/legal/${en}.md`, "utf8"), en).toContain(`${day} ${names[months.indexOf(month)]} ${year}`)
    }
  })
  it("fill in every period of the privacy policy, and list as many kinds of data as the French one", () => {
    const text = readFileSync("content/en/legal/PRIVACY.md", "utf8")
    expect(withLegalValues(text)).not.toMatch(/\{\{/)
    expect(LEGAL_VALUES.deactivatedOrganization).toBe(30)
    expect(() => withLegalValues("{{nope}}")).toThrow()
    const list = text.split("More precisely:")[1].split("An Organisation can export")[0]
    expect(list.match(/^- \*\*/gm)).toHaveLength(RETENTION.filter((e) => e.public).length)
  })
})

describe("the site for the other languages of the application", () => {
  it("is the English one: a page in another language than French leads to it", () => {
    expect(["fr", "fr-x-pseudo", "fr-CH"].map(siteLanguage)).toEqual(["fr", "fr", "fr"])
    expect(["en", "en-GB"].map(siteLanguage)).toEqual(["en", "en"])
  })
})
