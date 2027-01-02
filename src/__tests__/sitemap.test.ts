import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

const getMock = vi.hoisted(() => vi.fn())
vi.mock("next/headers", () => ({ headers: () => Promise.resolve({ get: getMock }) }))
vi.mock("@/lib/prisma", () => ({ prisma: { event: { findMany: vi.fn().mockResolvedValue([]), count: vi.fn().mockResolvedValue(1) } } }))
// The video entries read the runtime environment (src/lib/video-seo-context.ts): stubbed per test.
vi.mock("@/lib/env", () => ({
  env: {
    get NEXT_PUBLIC_APP_URL() {
      return process.env.NEXT_PUBLIC_APP_URL
    },
    get VIDEO_MEDIA_BASE_URL() {
      return process.env.VIDEO_MEDIA_BASE_URL || undefined
    },
  },
}))
vi.mock("@/lib/resolve-org", () => ({ resolveOrgSlug: vi.fn().mockResolvedValue(null) }))

function withHeaders(values: Record<string, string | null>) {
  getMock.mockImplementation((name: string) => values[name] ?? null)
}

// The apex host's sitemap lists the home and the documentation (SEO); other hosts keep their rules.
describe("sitemap on the apex host", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.benevol.app")
    vi.stubEnv("VIDEO_MEDIA_BASE_URL", "")
  })
  afterEach(() => vi.unstubAllEnvs())

  it("lists the home and every documentation page on www", async () => {
    withHeaders({ host: "www.benevol.app" })
    const sitemap = (await import("../app/sitemap")).default
    const entries = await sitemap()
    expect(entries.map((e) => e.url).slice(0, 30)).toEqual([
      "https://www.benevol.app/",
      "https://www.benevol.app/fonctionnalites",
      "https://www.benevol.app/fonctionnalites/toutes",
      // The editorial page on volunteer scheduling (#767).
      "https://www.benevol.app/logiciel-planning-benevoles",
      // The audience pages and their index (#872), then the pricing page (#950).
      "https://www.benevol.app/pour-qui",
      "https://www.benevol.app/benevoles-fete-de-village",
      "https://www.benevol.app/benevoles-festival",
      "https://www.benevol.app/benevoles-manifestation-sportive",
      "https://www.benevol.app/benevoles-mairie-commune",
      "https://www.benevol.app/planning-permanences-benevoles",
      "https://www.benevol.app/tarifs",
      // Spreadsheet and chat group, or a dedicated tool? (#871).
      "https://www.benevol.app/tableur-ou-outil-dedie",
      // The free software page (#1326).
      "https://www.benevol.app/logiciel-libre-benevoles",
      // The training path (2026-11-28).
      "https://www.benevol.app/se-former",
      // The service continuity page (#1357).
      "https://www.benevol.app/continuite-du-service",
      "https://www.benevol.app/manifeste",
      // The citation page (#1323).
      "https://www.benevol.app/citer",
      // The practical guides (#1258).
      "https://www.benevol.app/ressources",
      // The sign-up page (#934).
      "https://www.benevol.app/inscription",
      // What changed, rendered from CHANGELOG.md (#757).
      "https://www.benevol.app/nouveautes",
      // The product newsletters, archived (#944).
      "https://www.benevol.app/blog",
      // The platform in four totals (src/lib/public-figures.ts).
      "https://www.benevol.app/chiffres",
      "https://www.benevol.app/accessibilite",
      // Privacy and terms (#747), written in their page.tsx: no source file, so no lastmod.
      "https://www.benevol.app/legal/privacy",
      "https://www.benevol.app/legal/terms",
      "https://www.benevol.app/legal/sous-traitance",
      "https://www.benevol.app/legal/sous-traitants",
      "https://www.benevol.app/doc",
      "https://www.benevol.app/doc/admin",
      "https://www.benevol.app/doc/benevole",
    ])
    // Then the documentation units of content/guide/ (#649), each at /doc/<slug>, in reading order. No video:
    // without VIDEO_MEDIA_BASE_URL none can be played, so none is indexed.
    const { readDocUnits } = await import("../lib/doc-units")
    const units = readDocUnits()
    expect(entries.map((e) => e.url).slice(30, 30 + units.length)).toEqual(units.map((u) => `https://www.benevol.app/doc/${u.slug}`))
    // Then the blog posts of content/blog/ (#944), newest first, each dated the day it was sent.
    const { readBlogPosts } = await import("../lib/blog")
    const posts = readBlogPosts()
    expect(entries.map((e) => e.url).slice(30 + units.length, 30 + units.length + posts.length)).toEqual(posts.map((p) => `https://www.benevol.app/blog/${p.slug}`))
    // Then the practical guides of content/ressources/ (#1258), most useful first, dated their last check.
    const { readRessources } = await import("../lib/ressources")
    const guides = readRessources()
    expect(entries.map((e) => e.url).slice(30 + units.length + posts.length)).toEqual(guides.map((g) => `https://www.benevol.app/ressources/${g.slug}`))
    expect(entries.at(-1)?.lastModified).toEqual(new Date(`${guides.at(-1)!.updated}T00:00:00Z`))
    expect(entries.map((e) => e.url)).toContain("https://www.benevol.app/doc/revenir-sur-la-page-d-inscription")
    expect(entries.map((e) => e.url)).toContain("https://www.benevol.app/doc/configurer-les-creneaux")
    // Dates come from doc-lastmod.json, written at deploy from git: without it (tests,
    // development) no page claims a lastmod, rather than the build time.
    expect(entries.find((e) => e.url.endsWith("/doc/admin"))?.lastModified).toBeUndefined()
    expect(entries.find((e) => e.url.endsWith("/doc/revenir-sur-la-page-d-inscription"))?.lastModified).toBeUndefined()
  })

  it("lists the video library and each published, playable video, as /video-sitemap.xml does", async () => {
    vi.stubEnv("VIDEO_MEDIA_BASE_URL", "https://medias.benevol.app")
    withHeaders({ host: "www.benevol.app" })
    const sitemap = (await import("../app/sitemap")).default
    const entries = await sitemap()
    const { loadVideoCatalog } = await import("../lib/video-catalog-load")
    const { indexableVideos, videoSitemapUrls, videoSitemapXml } = await import("../lib/video-seo")
    const catalog = loadVideoCatalog()
    const listed = indexableVideos(catalog, "https://medias.benevol.app")
    expect(listed.length).toBeGreaterThan(0)
    const videoUrls = entries.map((e) => e.url).filter((u) => u.includes("/videos"))
    expect(videoUrls).toEqual(["https://www.benevol.app/videos", ...listed.map((v) => `https://www.benevol.app/videos/${v.id}`)])
    // Exactly the pages of the video sitemap, one selection for both.
    const xml = videoSitemapXml(videoSitemapUrls(catalog, { siteBase: "https://www.benevol.app", mediaBaseUrl: "https://medias.benevol.app" }))
    expect(videoUrls).toEqual([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]))
    // An unpublished (« À venir ») video never appears.
    for (const v of catalog.filter((v) => !v.published)) expect(videoUrls).not.toContain(`https://www.benevol.app/videos/${v.id}`)
    const first = entries.find((e) => e.url === `https://www.benevol.app/videos/${listed[0].id}`)
    expect(first?.lastModified).toEqual(new Date(`${listed[0].updatedAt}T00:00:00Z`))
  })

  it("stays empty on staging and on unknown hosts", async () => {
    const sitemap = (await import("../app/sitemap")).default
    withHeaders({ host: "staging.benevol.app" })
    expect(await sitemap()).toEqual([])
    withHeaders({ host: "evil-benevol.app" })
    expect(await sitemap()).toEqual([])
  })
})

describe("sitemap on an organisation host", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.benevol.app")
  })
  afterEach(() => vi.unstubAllEnvs())

  it("never lists the features page or the documentation", async () => {
    const { resolveOrgSlug } = await import("@/lib/resolve-org")
    vi.mocked(resolveOrgSlug).mockResolvedValue({ org: { id: "o", slug: "asso" } } as never)
    withHeaders({ host: "asso.benevol.app", "x-org-slug": "asso" })
    const sitemap = (await import("../app/sitemap")).default
    const urls = (await sitemap()).map((e) => e.url)
    expect(urls.some((u) => u.includes("/fonctionnalites") || u.includes("/doc"))).toBe(false)
  })

  // A public page that shows no event carries noindex: its own sitemap never lists it.
  it("lists the organisation's public page only while it shows an event", async () => {
    const { resolveOrgSlug } = await import("@/lib/resolve-org")
    const { prisma } = await import("@/lib/prisma")
    vi.mocked(resolveOrgSlug).mockResolvedValue({ org: { id: "o", slug: "asso" } } as never)
    withHeaders({ host: "asso.benevol.app", "x-org-slug": "asso" })
    const sitemap = (await import("../app/sitemap")).default
    vi.mocked(prisma.event.count).mockResolvedValueOnce(1 as never)
    expect((await sitemap()).map((e) => e.url)).toEqual(["https://asso.benevol.app"])
    vi.mocked(prisma.event.count).mockResolvedValueOnce(0 as never)
    expect(await sitemap()).toEqual([])
    expect(vi.mocked(prisma.event.count).mock.calls.at(-1)?.[0]?.where).toMatchObject({ organizationId: "o", publicStatus: "published", isListed: true, endDate: { gte: expect.any(Date) } })
  })
})
