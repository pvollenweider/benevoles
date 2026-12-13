import { describe, it, expect } from "vitest"
import fs from "fs"
import path from "path"
import { metaLengthProblems } from "../meta-length"
import { pageTitle } from "../seo-metadata"
import { renderFeaturesPage } from "../public-content"
import { apexSitemap, CONTENT_NAV, DOC_UNIT_PRIORITY, DOC_GUIDES, DOC_PAGES, linkSourcesToRoutes, PUBLIC_PAGES, publicPageMetadata, splitTitle } from "../doc-pages"

const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf-8")

// The public content pages (features and documentation), their metadata and the apex sitemap.
describe("PUBLIC_PAGES", () => {
  it("has a route file and a source file for every entry, so the sitemap never lists a 404", () => {
    for (const p of PUBLIC_PAGES) {
      expect(fs.existsSync(path.join(process.cwd(), "src/app", p.path, "page.tsx")), `route for ${p.path}`).toBe(true)
      if (p.source) expect(fs.existsSync(path.join(process.cwd(), p.source)), `source for ${p.path}`).toBe(true)
    }
  })

  // The dynamic segment src/app/doc/[slug] serves the documentation units (#649, doc-units.test.ts).
  it("lists every doc route that exists, and the features page, so a new page cannot be forgotten", () => {
    const docDir = path.join(process.cwd(), "src/app/doc")
    const routes = ["/doc", ...fs.readdirSync(docDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith("[") && fs.existsSync(path.join(docDir, d.name, "page.tsx"))).map((d) => `/doc/${d.name}`)]
    expect(DOC_PAGES.map((p) => p.path).sort()).toEqual(routes.sort())
    expect(PUBLIC_PAGES.map((p) => p.path)).toContain("/fonctionnalites")
    expect(DOC_GUIDES.map((p) => p.path)).toEqual(["/doc/admin", "/doc/benevole"])
    expect(CONTENT_NAV.map((p) => p.path)).toEqual(["/fonctionnalites", "/doc/admin", "/doc/benevole", "/blog"])
  })

  it("gives every page its own title and a description of about 140 to 160 characters", () => {
    const titles = PUBLIC_PAGES.map((p) => p.metaTitle)
    expect(new Set(titles).size).toBe(titles.length)
    for (const p of PUBLIC_PAGES) {
      expect(p.metaDescription.length, p.path).toBeGreaterThanOrEqual(130)
      expect(p.metaDescription.length, p.path).toBeLessThanOrEqual(165)
      expect(p.metaDescription).not.toBe(p.metaTitle)
    }
  })

  it("builds metadata with an absolute canonical on the apex host, Open Graph and indexing", () => {
    const m = publicPageMetadata("/fonctionnalites", "https://www.benevol.app/")
    // The site name after a vertical bar, never an em dash (#747).
    expect(m.title).toEqual({ absolute: "Fonctionnalités pour organiser vos bénévoles | benevol.app" })
    expect(m.alternates?.canonical).toBe("https://www.benevol.app/fonctionnalites")
    expect(m.openGraph).toMatchObject({ url: "https://www.benevol.app/fonctionnalites", siteName: "benevol.app", type: "website", locale: "fr_CH" })
    expect(m.robots).toMatchObject({ index: true, follow: true })
    expect(publicPageMetadata("/doc/admin", "https://www.benevol.app").alternates?.canonical).toBe("https://www.benevol.app/doc/admin")
    expect(() => publicPageMetadata("/nope", "https://x")).toThrow()
  })
})

describe("every public page's link preview", () => {
  it("has a large social card of its own, the large Twitter card and no em dash in its title", () => {
    for (const p of PUBLIC_PAGES) {
      const m = publicPageMetadata(p.path, "https://www.benevol.app")
      const image = { url: `https://www.benevol.app/og-image.png${p.path}`, width: 1200, height: 630, type: "image/png", alt: `${p.title}, benevol.app` }
      expect(m.openGraph, p.path).toMatchObject({ type: "website", siteName: "benevol.app", locale: "fr_CH", images: [image] })
      expect(m.twitter, p.path).toMatchObject({ card: "summary_large_image", description: p.metaDescription, images: [image] })
      expect(JSON.stringify(m.title), p.path).not.toMatch(/[—·]/)
      expect(m.description, p.path).toBe(p.metaDescription)
    }
  })

  it("declares privacy and terms, written in their page.tsx (no Markdown source)", () => {
    expect(PUBLIC_PAGES.filter((p) => p.path.startsWith("/legal/")).map((p) => p.path)).toEqual(["/legal/exploitant", "/legal/privacy", "/legal/terms", "/legal/sous-traitance", "/legal/sous-traitants"])
    expect(PUBLIC_PAGES.find((p) => p.path === "/legal/privacy")?.source).toBeNull()
  })
})

describe("FEATURES.md, the source of /fonctionnalites", () => {
  const md = read("content/pages/FEATURES.md")

  it("has one title and the main categories", () => {
    expect(md.match(/^# /gm)).toHaveLength(1)
    expect(splitTitle(md).title).toBe("Le planning de vos bénévoles, simplement")
    for (const h of ["Comment ça marche", "Préparer le planning", "Inscrire les bénévoles", "Garder chacun informé", "Voir où il manque du monde", "Tenir le jour J", "Après l'événement", "Vos membres et leurs données", "Démarrer"]) {
      expect(md).toContain(`## ${h}`)
    }
  })

  it("links the guides by file (readable on GitHub), rendered as site links", () => {
    expect(md).toContain("](../guide/GUIDE_ADMIN.md)")
    const site = linkSourcesToRoutes(md)
    expect(site).toContain("](/doc/admin)")
    expect(site).toContain("](/doc/benevole)")
    expect(site).not.toContain("GUIDE_ADMIN.md")
  })

  it("announces nothing that isn't built yet (audit of the open tickets)", () => {
    // The organization logo shipped with #300 and left this list.
    for (const future of [/recherche d'adresse/i, /QR/i, /photo/i, /ouverture programm/i, /aperçu avant import/i, /rôle organisateur/i]) {
      expect(md, String(future)).not.toMatch(future)
    }
  })

  it("announces the organization logo now that it is built (#300)", () => {
    expect(md).toMatch(/votre logo/)
  })

  it("is copied into the runtime image, like the guides", () => {
    expect(read("Dockerfile")).toContain("/app/content/pages/FEATURES.md ./content/pages/FEATURES.md")
  })
})

describe("/logiciel-planning-benevoles, the editorial page on volunteer scheduling (#767)", () => {
  const page = PUBLIC_PAGES.find((p) => p.path === "/logiciel-planning-benevoles")!

  it("is a public page rendered from its own source, copied into the image, outside the header navigation", () => {
    expect(page.source).toBe("content/pages/LOGICIEL-PLANNING-BENEVOLES.md")
    expect(splitTitle(read(page.source!)).title).toBe(page.title)
    expect(CONTENT_NAV.map((p) => p.path)).not.toContain(page.path)
    expect(read("Dockerfile")).toContain("/app/content/pages/LOGICIEL-PLANNING-BENEVOLES.md ./content/pages/LOGICIEL-PLANNING-BENEVOLES.md")
  })

  it("has a title and a description that fit search results", () => {
    expect(metaLengthProblems(pageTitle(page.metaTitle), page.metaDescription)).toEqual([])
    expect(page.metaTitle.toLowerCase()).toContain("planning pour bénévoles")
  })

  it("is linked from the home and from /fonctionnalites (internal links), its source link made a site link", () => {
    expect(read("src/app/page.tsx")).toContain('href="/logiciel-planning-benevoles"')
    expect(read("content/pages/FEATURES.md")).toContain("](LOGICIEL-PLANNING-BENEVOLES.md)")
    expect(linkSourcesToRoutes("[a](LOGICIEL-PLANNING-BENEVOLES.md)")).toBe("[a](/logiciel-planning-benevoles)")
  })

  it("renders its FAQ: answers as HTML with site links for the page, as plain text for the FAQPage", () => {
    const rendered = renderFeaturesPage(null, page.source!, page.title)
    expect(rendered.title).toBe("Logiciel de planning pour bénévoles")
    const faq = rendered.sections.find((s) => s.id === "questions-frequentes")!.faq!
    expect(faq.length).toBeGreaterThanOrEqual(6)
    const small = faq.find((q) => q.id === "est-ce-adapte-a-une-petite-association")!
    expect(small.html).toContain('href="/doc/premiers-pas"')
    expect(small.text).toContain("la liste des premiers pas vous guide")
    for (const q of faq) expect(q.text, q.question).not.toMatch(/[<>[\]*`]/)
  })
})

// #934: the sign-up page had a title only (« Demander un espace », 18 characters, no site name).
describe("/inscription, the sign-up page", () => {
  const page = PUBLIC_PAGES.find((p) => p.path === "/inscription")!

  it("has a branded title of 30 to 66 characters, a canonical on www and its own link preview", () => {
    const m = publicPageMetadata("/inscription", "https://www.benevol.app")
    expect(m.title).toEqual({ absolute: "Demander un espace pour votre association | benevol.app" })
    expect(metaLengthProblems(pageTitle(page.metaTitle), page.metaDescription)).toEqual([])
    expect(m.alternates?.canonical).toBe("https://www.benevol.app/inscription")
    expect(m.openGraph).toMatchObject({
      url: "https://www.benevol.app/inscription",
      title: "Demander un espace pour votre association | benevol.app",
      description: page.metaDescription,
      images: [expect.objectContaining({ url: "https://www.benevol.app/og-image.png/inscription", width: 1200, height: 630 })],
    })
    expect(m.robots).toMatchObject({ index: true, follow: true })
  })

  it("is in the sitemap on every instance, outside the header navigation, and its page uses this metadata", () => {
    for (const hosted of [true, false]) {
      expect(apexSitemap("https://x.example", () => null, [], hosted).map((e) => e.url), String(hosted)).toContain("https://x.example/inscription")
    }
    expect(CONTENT_NAV.map((p) => p.path)).not.toContain("/inscription")
    expect(read("src/app/inscription/page.tsx")).toContain('publicPageMetadata("/inscription", apexBaseUrl())')
  })
})

describe("linkSourcesToRoutes", () => {
  // GUIDE_BENEVOLE.md is the welcome of /doc/benevole since the split (#649): a link to it leads there.
  it("rewrites links to the root sources, an anchor kept, from the root or from guide/", () => {
    expect(linkSourcesToRoutes("[a](GUIDE_ADMIN.md) [b](GUIDE_BENEVOLE.md#confirmation)")).toBe("[a](/doc/admin) [b](/doc/benevole#confirmation)")
    expect(linkSourcesToRoutes("[a](../GUIDE_ADMIN.md#creer-un-evenement)")).toBe("[a](/doc/admin#creer-un-evenement)")
  })

  // The sources live in content/ (pages/, legal/, guide/, blog/): a link between them, or from them to the
  // root, is relative to the file so that it works on GitHub, and leads to the same page.
  it("rewrites the relative links between the folders of content/ and to the root", () => {
    expect(linkSourcesToRoutes("[a](../guide/GUIDE_ADMIN.md) [b](../legal/SOUS-TRAITANTS.md#x) [c](TARIFS.md)")).toBe("[a](/doc/admin) [b](/legal/sous-traitants#x) [c](/tarifs)")
    expect(linkSourcesToRoutes("[a](../../CHANGELOG.md) [b](../guide/rappels.md#y) [c](rappels.md)")).toBe("[a](/nouveautes) [b](/doc/rappels#y) [c](/doc/rappels)")
    expect(linkSourcesToRoutes("[a](../content/guide/GUIDE_ADMIN.md) [b](content/pages/FEATURES.md)")).toBe("[a](/doc/admin) [b](/fonctionnalites)")
  })

  it("rewrites links to the documentation units (#649), by path from the root or relative from another unit", () => {
    expect(linkSourcesToRoutes("[a](content/guide/revenir-sur-la-page.md)")).toBe("[a](/doc/revenir-sur-la-page)")
    expect(linkSourcesToRoutes("[a](content/guide/confirmation.md#le-lien)")).toBe("[a](/doc/confirmation#le-lien)")
    // The path before the move to content/ (#1106 phase 2), as older texts still write it.
    expect(linkSourcesToRoutes("[a](guide/confirmation.md#le-lien) [b](../../guide/s-inscrire.md)")).toBe("[a](/doc/confirmation#le-lien) [b](/doc/s-inscrire)")
    expect(linkSourcesToRoutes("[a](confirmation.md#le-lien) et [b](s-inscrire.md)")).toBe("[a](/doc/confirmation#le-lien) et [b](/doc/s-inscrire)")
  })

  it("leaves other links alone: site paths, URLs, the guide index, files elsewhere", () => {
    const md = "[a](/doc/admin) [b](https://example.org/x.md) [c](README.md) [d](content/guide/README.md) [e](docs/retention.md) [f](SECURITY.md) [g](../../docs/retention.md) [h](../x.md) [i](https://github.com/pvollenweider/benevoles/blob/main/CHANGELOG.md)"
    expect(linkSourcesToRoutes(md)).toBe(md)
  })

  // #757: CHANGELOG.md is the source of /nouveautes, a version's anchor kept (#762 links to one).
  it("rewrites a link to CHANGELOG.md to the public changelog", () => {
    expect(linkSourcesToRoutes("[a](CHANGELOG.md) [b](CHANGELOG.md#2.1.0)")).toBe("[a](/nouveautes) [b](/nouveautes#2.1.0)")
  })
})

describe("apexSitemap", () => {
  // Privacy and terms too (#747), like the data processing documents.
  it("lists the home, the features page, the legal pages and the documentation on the apex host, with the source file's date", () => {
    const d = new Date("2026-09-30T10:00:00Z")
    const entries = apexSitemap("https://www.benevol.app/", (src) => (src === "content/pages/FEATURES.md" ? d : null))
    expect(entries[0]).toEqual({ url: "https://www.benevol.app/", changeFrequency: "weekly", priority: 1 })
    expect(entries.map((e) => e.url)).toEqual(["https://www.benevol.app/", "https://www.benevol.app/fonctionnalites", "https://www.benevol.app/fonctionnalites/toutes", "https://www.benevol.app/logiciel-planning-benevoles", "https://www.benevol.app/pour-qui", "https://www.benevol.app/benevoles-fete-de-village", "https://www.benevol.app/benevoles-festival", "https://www.benevol.app/benevoles-manifestation-sportive", "https://www.benevol.app/benevoles-mairie-commune", "https://www.benevol.app/planning-permanences-benevoles", "https://www.benevol.app/tarifs", "https://www.benevol.app/tableur-ou-outil-dedie", "https://www.benevol.app/logiciel-libre-benevoles", "https://www.benevol.app/se-former", "https://www.benevol.app/continuite-du-service", "https://www.benevol.app/manifeste", "https://www.benevol.app/citer", "https://www.benevol.app/ressources", "https://www.benevol.app/inscription", "https://www.benevol.app/nouveautes", "https://www.benevol.app/blog", "https://www.benevol.app/chiffres", "https://www.benevol.app/accessibilite", "https://www.benevol.app/legal/privacy", "https://www.benevol.app/legal/terms", "https://www.benevol.app/legal/sous-traitance", "https://www.benevol.app/legal/sous-traitants", "https://www.benevol.app/doc", "https://www.benevol.app/doc/admin", "https://www.benevol.app/doc/benevole"])
    expect(entries.find((e) => e.url.endsWith("/fonctionnalites"))).toMatchObject({ lastModified: d, priority: 0.9 })
    expect(entries.find((e) => e.url.endsWith("/doc/benevole"))).not.toHaveProperty("lastModified")
  })

  it("dates the home by the later of its own files' last commits", () => {
    const early = new Date("2026-10-01T10:00:00Z")
    const late = new Date("2026-11-17T08:00:00Z")
    const dates: Record<string, Date> = { "src/app/page.tsx": early, "content/pages/FAQ-ACCUEIL.md": late }
    const entries = apexSitemap("https://www.benevol.app", (src) => dates[src] ?? null)
    expect(entries[0]).toEqual({ url: "https://www.benevol.app/", changeFrequency: "weekly", priority: 1, lastModified: late })
  })

  it("lists the documentation units after the pages, with their own file's date (#649)", () => {
    const d = new Date("2026-10-01T10:00:00Z")
    const entries = apexSitemap("https://www.benevol.app", (src) => (src === "content/guide/b.md" ? d : null), [{ slug: "a", source: "content/guide/a.md" }, { slug: "b", source: "content/guide/b.md" }])
    expect(entries.slice(-2)).toEqual([
      { url: "https://www.benevol.app/doc/a", changeFrequency: "monthly", priority: DOC_UNIT_PRIORITY },
      { url: "https://www.benevol.app/doc/b", changeFrequency: "monthly", priority: DOC_UNIT_PRIORITY, lastModified: d },
    ])
  })
})
