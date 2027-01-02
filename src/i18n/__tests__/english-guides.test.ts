import { afterEach, describe, expect, it } from "vitest"
import { globSync, readFileSync } from "node:fs"
import path from "node:path"
import titles from "../../../content/en/guide-titles.json"
import { ENGLISH_GUIDES, ENGLISH_GUIDE_SECTIONS, isEnglishGuide } from "../guide-paths"
import { inLanguage } from "../language-scope"
import { keepPublishedLanguages } from "../published-languages"
import { GUIDE_PATHS, SITE_PATHS, siteHref } from "../site-paths"
import { DOC_FAQ, docFaqHref } from "@/lib/doc-faq"
import { docUnitHref } from "@/lib/doc-href"
import { docJumpLinks, docMenuSections } from "@/lib/doc-navigation"
import { DOC_ROLES, docUnitMetadata, docUnitProblems, loadDocUnits, type DocUnit } from "@/lib/doc-units"
import { loadGuides, resolveGuide } from "@/lib/guides"
import { ADMIN_HELP_LINKS, SECTION_DOC_LINKS, adminHelpLink } from "@/lib/help-links"
import { docUrl } from "@/lib/notifications/templates/shared"
import { docUnitHeadingIds, renderDocUnit } from "@/lib/public-content"
import { isServerNotFound } from "@/lib/server-not-found"
import { socialCardFor } from "@/lib/social-card"
import { docUnitJsonLd } from "@/lib/structured-data"
import { metaLengthProblems } from "@/lib/meta-length"
import { pageTitle } from "@/lib/seo-metadata"
import { loadSiteVideos } from "@/lib/video-languages"

const BASE = "https://www.benevol.app"
const english = <T,>(fn: () => T) => inLanguage("en", fn)
afterEach(() => keepPublishedLanguages([]))

const french = loadDocUnits()
const guides = loadGuides("en")
const pairs = Object.entries(ENGLISH_GUIDES).map(([fr, en]) => [en, french.find((u) => u.slug === fr)!, guides.find((u) => u.slug === en)!] as const)
const videoPages = new Set(loadSiteVideos("en").map((v) => `/en/videos/${v.id}`))
const videosOf = (unit: DocUnit) => [...unit.body.matchAll(/(?:<!-- video: |\/videos\/)([A-Z_]+)/g)].map((m) => m[1])
const images = (unit: DocUnit) => [...unit.body.matchAll(/!\[([^\]]*)\]\(([^)\s]+)/g)].map((m) => ({ alt: m[1], file: path.basename(m[2]) }))
const levels = (unit: DocUnit) => [...renderDocUnit(unit).matchAll(/<h([1-6]) id=/g)].map((m) => m[1])

describe("the guides in English", () => {
  it("are one file each, named in the list, under a name that no French guide has", () => {
    const files = globSync("content/en/guide/*.md").map((f) => path.basename(f, ".md")).filter((f) => f !== f.toUpperCase())
    expect(files.toSorted()).toEqual(Object.values(ENGLISH_GUIDES).toSorted())
    const names = new Set(french.flatMap((u) => [u.slug, ...u.aliases]))
    for (const file of [...files, "volunteers", "organisers"]) expect(names.has(file), file).toBe(false)
    for (const slug of Object.keys(ENGLISH_GUIDES)) expect(names.has(slug), slug).toBe(true)
  })
  it("are listed with every other guide, in the same order, the others under an English title that says « in French »", () => {
    expect(guides.map((u) => `${u.group} ${u.order}`)).toEqual(french.map((u) => `${u.group} ${u.order}`))
    expect(Object.keys(titles).toSorted()).toEqual(french.map((u) => u.slug).filter((slug) => !ENGLISH_GUIDES[slug]).toSorted())
    expect(new Set(guides.map((u) => u.title)).size).toBe(guides.length)
    for (const unit of guides) expect(unit.title.endsWith(" (in French)"), unit.slug).toBe(!isEnglishGuide(unit.slug))
    expect(docUnitProblems(guides.filter((u) => isEnglishGuide(u.slug)).map((u) => ({ ...u, related: [] })))).toEqual([])
    for (const unit of guides) for (const slug of unit.related) expect(guides.some((u) => u.slug === slug), `${unit.slug}: ${slug}`).toBe(true)
  })
  it.each(pairs)("%s has the sections and the pictures of the French one, and no French left", (_, fr, en) => {
    expect(levels(en)).toEqual(levels(fr))
    expect(images(en).map((i) => i.file)).toEqual(images(fr).map((i) => i.file))
    expect(videosOf(en)).toEqual(videosOf(fr))
    for (const { alt } of images(en)) expect(alt).not.toBe("")
    expect(metaLengthProblems(pageTitle(en.metaTitle ?? en.title), en.summary)).toEqual([])
    // The address of a French page is not text.
    expect(`${en.title} ${en.summary} ${en.body}`.replace(/\]\([^)\s]+\)/g, "]")).not.toMatch(/[«»]|\b(?:créneau|bénévole|inscription)\b/)
  })
  it("link to guides and sections that exist, and say when the page is in French", () => {
    const problems: string[] = []
    // Each guide drawn once, however many links lead to it.
    const sections = new Map<DocUnit, string[]>()
    const sectionsOf = (unit: DocUnit) => sections.get(unit) ?? sections.set(unit, docUnitHeadingIds(unit)).get(unit)!
    const files = globSync("content/en/guide/*.md").map((f) => [f, readFileSync(f, "utf8")] as const)
    for (const [file, text] of files) {
      const own = guides.find((u) => u.source === file)
      for (const [, label, href] of text.replace(/`[^`\n]*`/g, "").matchAll(/(?<!!)\[([^\]]+)\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|mailto:)/.test(href)) continue
        const [target, anchor] = href.split("#")
        if (target.endsWith("SE-FORMER.md")) continue
        if (target.startsWith("/en/") && Object.values(SITE_PATHS).includes(target)) continue
        if (videoPages.has(target)) continue
        const unit = target ? [...guides.filter((u) => isEnglishGuide(u.slug)), ...french].find((u) => path.join(path.dirname(file), target) === u.source) : own
        if (!unit) problems.push(`${file}: ${href}`)
        else if (anchor && !sectionsOf(unit).includes(anchor)) problems.push(`${file}: ${href} has no such section`)
        else if (!isEnglishGuide(unit.slug) && ENGLISH_GUIDES[unit.slug]) problems.push(`${file}: ${href} exists in English`)
        else if (!isEnglishGuide(unit.slug) && !/in French/.test(label)) problems.push(`${file}: “${label}” does not say that its page is in French`)
      }
    }
    expect(problems).toEqual([])
  })
})

describe("a guide's page in English", () => {
  const reminders = guides.find((u) => u.slug === "reminders")!
  it("answers at its English name only", () => {
    expect(resolveGuide("reminders", "en")).toEqual({ unit: reminders })
    for (const slug of ["rappels", "creer-un-evenement", "nothing"]) expect(resolveGuide(slug, "en"), slug).toBeNull()
    expect([resolveGuide("reminders", "fr"), "unit" in resolveGuide("rappels", "fr")!]).toEqual([null, true])
    const missing = (pathname: string) => isServerNotFound(pathname, { hasOrg: false, docSlugExists: () => true, videoExists: () => true, blogPostExists: () => true, ressourceExists: () => true })
    expect(["/en/doc", "/en/doc/volunteers", "/en/doc/organisers", "/en/doc/reminders", "/en/doc/rappels", "/en/doc/nothing"].map(missing)).toEqual([false, false, false, false, true, true])
  })
  it("names its own address, the French one, and no Markdown variant", () => {
    keepPublishedLanguages(["en"])
    const languages = { fr: `${BASE}/doc/rappels`, en: `${BASE}/en/doc/reminders`, "x-default": `${BASE}/doc/rappels` }
    const meta = english(() => docUnitMetadata(reminders, BASE))
    expect(meta.alternates).toEqual({ canonical: `${BASE}/en/doc/reminders`, languages })
    expect(docUnitMetadata(french.find((u) => u.slug === "rappels")!, BASE).alternates).toMatchObject({ canonical: `${BASE}/doc/rappels`, languages })
  })
  it("has its menu, its card and its structured data in English", () => {
    english(() => {
      expect(docMenuSections(guides, "reminders").map((s) => s.title)).toEqual(["Volunteers", "Organisers", "For everyone"])
      expect(docJumpLinks(docUnitHeadingIds(reminders))).toEqual([{ href: "#for-volunteers", label: "For volunteers" }, { href: "#for-organisers", label: "For organisers" }])
      expect(socialCardFor("/en/doc/reminders", guides)).toMatchObject({ title: reminders.title, footer: "For organisers and volunteers" })
      expect(JSON.stringify(docUnitJsonLd(reminders, BASE))).not.toMatch(/app\/doc#|[éèà]|"inLanguage":"fr"/)
    })
  })
})

describe("the links of the application to a guide", () => {
  const at = (unit: DocUnit, anchor: string) => docUnitHeadingIds(unit).indexOf(anchor)
  it("lead to the same section in English", () => {
    for (const [target, anchor] of Object.entries(ENGLISH_GUIDE_SECTIONS)) {
      const [slug, section] = target.split("#")
      const place = at(french.find((u) => u.slug === slug)!, section)
      expect(place, target).toBeGreaterThan(-1)
      expect(at(guides.find((u) => u.slug === ENGLISH_GUIDES[slug])!, anchor), target).toBe(place)
      expect(siteHref(`/doc/${target}`, "en")).toBe(`/en/doc/${ENGLISH_GUIDES[slug]}#${anchor}`)
    }
  })
  it("have a name for every section they use", () => {
    const sources = globSync("src/**/*.{ts,tsx}").filter((f) => !f.includes("__tests__") && !f.includes("generated")).map((f) => readFileSync(f, "utf8")).join("\n")
    const written = [...sources.matchAll(/"\/doc\/([a-z0-9-]+#[a-z0-9-]+)"/g)].map((m) => m[1])
    const used = [...written, ...Object.values(DOC_FAQ).flat().filter((i) => i.heading).map((i) => `${i.unit}#${i.heading}`), ...[...Object.values(SECTION_DOC_LINKS.benevole), ...Object.values(ADMIN_HELP_LINKS)].map((target) => docUrl(target).split("/doc/")[1]).filter((t) => t.includes("#"))]
    expect(used.length).toBeGreaterThan(10)
    for (const target of used) if (ENGLISH_GUIDES[target.split("#")[0]]) expect(ENGLISH_GUIDE_SECTIONS, target).toHaveProperty([target])
  })
  it("follow the reader's language in an email once the site in English is open", () => {
    const link = () => docUrl(SECTION_DOC_LINKS.benevole.cancelShift).split("/").slice(3).join("/")
    expect(english(link)).toBe("doc/ma-page-personnelle#annuler-un-creneau")
    keepPublishedLanguages(["en"])
    expect([link(), english(link)]).toEqual(["doc/ma-page-personnelle#annuler-un-creneau", "en/doc/my-sign-ups#cancel-a-shift"])
  })
  it("name the guide in English on the organisers' screens", () => {
    expect(adminHelpLink("/admin/events/[id]/qr", french).section).toBe("QR code")
    expect(english(() => adminHelpLink("/admin/events/[id]/qr", guides))).toEqual({ section: "Share the event link", href: "/doc/partager-le-lien#qr-code" })
    expect(english(() => adminHelpLink("/admin/events/[id]/log", guides)).section).toBe("Event log")
  })
  it("reach a guide from every frequent question", () => {
    for (const role of DOC_ROLES) for (const item of DOC_FAQ[role]) {
      const href = english(() => docFaqHref(item)).split("#")[0]
      expect(guides.map((u) => docUnitHref(u.slug)), href).toContain(href)
    }
  })
  it("leave the top of a guide when a section has no English name", () => {
    expect(siteHref("/doc/rappels#inconnue", "en")).toBe("/en/doc/reminders")
    expect(Object.keys(GUIDE_PATHS).some((p) => p in SITE_PATHS)).toBe(false)
  })
})
