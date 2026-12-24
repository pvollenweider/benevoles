import { afterEach, describe, it, expect, vi } from "vitest"
import { breadcrumbNode, CONTACT_EMAIL, blogPostJsonLd, docUnitJsonLd, HOSTED_APPLICATION_DISAMBIGUATION, HOSTED_ORGANIZATION_DISAMBIGUATION, jsonLdScript, ORGANIZATION_DESCRIPTION, organizationNode, publicPageJsonLd, softwareApplicationNode, websiteNode } from "../structured-data"
import { docGroup, loadDocUnits, type DocUnit } from "../doc-units"
import { featuresPageFaq, renderFeaturesPage } from "../public-content"
import fs from "fs"
import path from "path"

const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), "utf-8")

const BASE = "https://www.benevol.app"
type Node = Record<string, unknown> & { "@type": string }
const graphOf = (doc: Record<string, unknown>) => {
  expect(doc["@context"]).toBe("https://schema.org")
  return doc["@graph"] as Node[]
}
const types = (doc: Record<string, unknown>) => graphOf(doc).map((n) => n["@type"])

const unit: DocUnit = {
  slug: "presences-le-jour-j",
  title: "Présences le jour J",
  roles: ["admin", "benevole"],
  group: "jour-j",
  order: 10,
  summary: "Pointer les arrivées le jour J, depuis un téléphone, et voir qui manque encore à l'appel.",
  related: [],
  legacy: [],
  aliases: [],
  body: "Texte.\n",
  source: "content/guide/presences-le-jour-j.md",
}

describe("shared nodes", () => {
  it("tie every page to one publisher and one site, by stable ids on the home", () => {
    expect(organizationNode(BASE)).toMatchObject({
      "@type": "Organization",
      "@id": `${BASE}/#organization`,
      url: `${BASE}/`,
      description: ORGANIZATION_DESCRIPTION,
      logo: { "@type": "ImageObject", url: `${BASE}/apple-icon.png`, width: 180, height: 180 },
    })
    // The code everywhere; the YouTube channel is the hosted service's own.
    expect(organizationNode(BASE, true).sameAs).toEqual(["https://github.com/pvollenweider/benevoles", "https://www.youtube.com/@benevolapp", "https://www.getapp.fr/software/2408397/benevol-app"])
    expect(organizationNode(BASE, false).sameAs).toEqual(["https://github.com/pvollenweider/benevoles"])
    expect(ORGANIZATION_DESCRIPTION).toMatch(/logiciel libre de planning pour bénévoles\.$/)
    expect(websiteNode(`${BASE}/`)).toMatchObject({ "@type": "WebSite", "@id": `${BASE}/#website`, inLanguage: "fr", publisher: { "@id": `${BASE}/#organization` } })
  })

  it("give the publisher's contact point, in French, only when the instance has a contact address", () => {
    const org = organizationNode(BASE)
    if (CONTACT_EMAIL) expect(org.contactPoint).toEqual({ "@type": "ContactPoint", contactType: "customer support", email: CONTACT_EMAIL, availableLanguage: "fr" })
    else expect(org).not.toHaveProperty("contactPoint")
  })

  it("describe the application as a free, open source web application", () => {
    expect(softwareApplicationNode(BASE, "D")).toMatchObject({
      "@type": "SoftwareApplication",
      operatingSystem: "Web",
      applicationCategory: "BusinessApplication",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "CHF" },
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
    })
  })

  it("number a breadcrumb from 1, every item but the last with its absolute URL", () => {
    expect(breadcrumbNode(BASE, "/doc/x", [{ name: "Documentation", path: "/doc" }, { name: "X" }])).toEqual({
      "@type": "BreadcrumbList",
      "@id": `${BASE}/doc/x#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Documentation", item: `${BASE}/doc` },
        { "@type": "ListItem", position: 2, name: "X" },
      ],
    })
  })
})

describe("publicPageJsonLd", () => {
  it("describes a page, its breadcrumb from the home, the site and its publisher", () => {
    const doc = publicPageJsonLd("/doc/admin", BASE)
    expect(types(doc)).toEqual(["WebPage", "BreadcrumbList", "WebSite", "Organization"])
    const [page, crumbs] = graphOf(doc)
    expect(page).toMatchObject({ "@id": `${BASE}/doc/admin#webpage`, url: `${BASE}/doc/admin`, inLanguage: "fr", breadcrumb: { "@id": `${BASE}/doc/admin#breadcrumb` } })
    expect((crumbs.itemListElement as { name: string }[]).map((c) => c.name)).toEqual(["Accueil", "Documentation", "Guide organisateur"])
  })

  it("dates a page by its source file's last commit, and leaves the date out when unknown", () => {
    const d = new Date("2026-11-10T09:00:00Z")
    const dated = graphOf(publicPageJsonLd("/tarifs", BASE, [], (src) => (src === "content/pages/TARIFS.md" ? d : null)))[0]
    expect(dated.dateModified).toBe("2026-11-10T09:00:00.000Z")
    expect(graphOf(publicPageJsonLd("/tarifs", BASE))[0]).not.toHaveProperty("dateModified")
  })

  it("makes /doc a collection, and the features page describe the application", () => {
    expect(types(publicPageJsonLd("/doc", BASE))[0]).toBe("CollectionPage")
    expect(types(publicPageJsonLd("/fonctionnalites", BASE))).toContain("SoftwareApplication")
    expect(types(publicPageJsonLd("/legal/privacy", BASE))).not.toContain("SoftwareApplication")
    expect(types(publicPageJsonLd("/logiciel-planning-benevoles", BASE))).toContain("SoftwareApplication")
    // #1326: the free software page presents the application too.
    expect(types(publicPageJsonLd("/logiciel-libre-benevoles", BASE))).toContain("SoftwareApplication")
  })

  // Answer engines mix the hosted service up with other organisations named « benevol »: the
  // publisher and the application each say what they are, on the hosted service only, and
  // without naming anyone else (the citation page does that, once).
  it("says what the publisher and the application are on the hosted service, and names no other organisation", () => {
    const org = organizationNode(BASE, true)
    const app = softwareApplicationNode(BASE, "Planning des bénévoles.", true)
    expect(org.disambiguatingDescription).toBe(HOSTED_ORGANIZATION_DISAMBIGUATION)
    expect(app.disambiguatingDescription).toBe(HOSTED_APPLICATION_DISAMBIGUATION)
    expect(HOSTED_ORGANIZATION_DISAMBIGUATION).toMatch(/^Éditeur du logiciel libre/)
    expect(HOSTED_APPLICATION_DISAMBIGUATION).toMatch(/^Logiciel libre/)
    for (const node of [org, app]) {
      expect(node).not.toHaveProperty("alternateName")
      expect(String(node.disambiguatingDescription)).not.toMatch(/Suisse|jobs/i)
    }
    expect(organizationNode(BASE, false)).not.toHaveProperty("disambiguatingDescription")
    expect(softwareApplicationNode(BASE, "Planning des bénévoles.", false)).not.toHaveProperty("disambiguatingDescription")
  })

  // The graphs the pages really render read the instance's configuration: a page with both nodes,
  // a guide page and a blog post, on the hosted service and on another instance.
  describe("on the rendered graphs", () => {
    afterEach(() => vi.unstubAllEnvs())
    const graphs = () => [
      publicPageJsonLd("/logiciel-libre-benevoles", BASE),
      docUnitJsonLd(loadDocUnits()[0], BASE),
      blogPostJsonLd({ slug: "un-article", title: "Un article", summary: "Résumé.", date: "2026-11-28" }, BASE),
    ]
    const described = (graph: unknown) => graphOf(graph as Parameters<typeof graphOf>[0]).filter((n) => "disambiguatingDescription" in n).map((n) => n["@type"])

    it("the hosted service carries the descriptions", () => {
      vi.stubEnv("HOSTED_SERVICE", "true")
      const [page, guide, post] = graphs()
      expect(described(page)).toEqual(["Organization", "SoftwareApplication"])
      expect(described(guide)).toEqual(["Organization"])
      expect(described(post)).toEqual(["Organization"])
    })

    it("another instance carries none", () => {
      vi.stubEnv("HOSTED_SERVICE", "false")
      for (const graph of graphs()) expect(JSON.stringify(graph)).not.toContain("disambiguatingDescription")
    })
  })

  // #1323: the citation page describes the application and its publisher by their stable @ids,
  // never as another software (no alternateName).
  it("links /citer's page to the application and the organisation nodes, without alternateName", () => {
    const doc = publicPageJsonLd("/citer", BASE)
    expect(types(doc)).toContain("SoftwareApplication")
    const page = graphOf(doc)[0]
    expect(page.about).toEqual([{ "@id": `${BASE}/#application` }, { "@id": `${BASE}/#organization` }])
    expect(page).not.toHaveProperty("alternateName")
  })

  // #1326: the free software page's visible FAQ becomes its FAQPage, through the same mechanism.
  it("passes the free software page's FAQ to a FAQPage node", () => {
    const faq = featuresPageFaq(renderFeaturesPage(null, "content/pages/LOGICIEL-LIBRE-BENEVOLES.md"))
    expect(faq.length).toBeGreaterThanOrEqual(3)
    const node = graphOf(publicPageJsonLd("/logiciel-libre-benevoles", BASE, faq)).find((n) => n["@type"] === "FAQPage")!
    expect((node.mainEntity as { name: string }[]).map((q) => q.name)).toEqual(faq.map((q) => q.question))
  })

  // #767: only the questions a page renders, word for word, never a FAQ the page doesn't show.
  it("adds a FAQPage only when the page passes the questions it shows", () => {
    expect(types(publicPageJsonLd("/logiciel-planning-benevoles", BASE))).not.toContain("FAQPage")
    const faq = [{ question: "Est-ce gratuit ?", answer: "Oui." }]
    const node = graphOf(publicPageJsonLd("/logiciel-planning-benevoles", BASE, faq)).find((n) => n["@type"] === "FAQPage")
    expect(node).toEqual({
      "@type": "FAQPage",
      "@id": `${BASE}/logiciel-planning-benevoles#faq`,
      inLanguage: "fr",
      mainEntity: [{ "@type": "Question", name: "Est-ce gratuit ?", acceptedAnswer: { "@type": "Answer", text: "Oui." } }],
    })
  })
})

// #872, #950: the audience pages sit under « Pour qui ? »; the pricing page states the free offer.
describe("the audience and pricing pages", () => {
  it("draws an audience page's breadcrumb through its index", () => {
    const crumbs = graphOf(publicPageJsonLd("/benevoles-festival", BASE)).find((n) => n["@type"] === "BreadcrumbList")!
    expect(crumbs.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Accueil", item: `${BASE}/` },
      { "@type": "ListItem", position: 2, name: "Pour qui ?", item: `${BASE}/pour-qui` },
      { "@type": "ListItem", position: 3, name: "Festivals" },
    ])
    const index = graphOf(publicPageJsonLd("/pour-qui", BASE)).find((n) => n["@type"] === "BreadcrumbList")!
    expect((index.itemListElement as { name: string }[]).map((c) => c.name)).toEqual(["Accueil", "Pour qui ?"])
    // #1325: the town hall page sits under the same index.
    const townHall = graphOf(publicPageJsonLd("/benevoles-mairie-commune", BASE)).find((n) => n["@type"] === "BreadcrumbList")!
    expect((townHall.itemListElement as { name: string }[]).map((c) => c.name)).toEqual(["Accueil", "Pour qui ?", "Mairies, communes et collectivités"])
  })

  it("describes the application on the pricing page, not on an audience page", () => {
    expect(types(publicPageJsonLd("/tarifs", BASE))).toContain("SoftwareApplication")
    expect(types(publicPageJsonLd("/benevoles-fete-de-village", BASE))).not.toContain("SoftwareApplication")
  })
})

// #951: the features page's FAQPage is the questions it renders, from FEATURES.md.
describe("the features page's FAQ", () => {
  it("is the FAQ section of FEATURES.md, word for word", () => {
    const page = renderFeaturesPage(null)
    const faq = featuresPageFaq(page)
    const shown = page.sections.find((s) => s.id === "questions-frequentes")!.faq!
    expect(faq).toEqual(shown.map((q) => ({ question: q.question, answer: q.text })))
    const node = graphOf(publicPageJsonLd("/fonctionnalites", BASE, faq)).find((n) => n["@type"] === "FAQPage")!
    expect((node.mainEntity as { name: string }[]).map((q) => q.name)).toEqual(shown.map((q) => q.question))
    expect(read("src/app/fonctionnalites/page.tsx")).toContain("featuresPageFaq(page)")
  })
})

describe("docUnitJsonLd", () => {
  it("is a technical article in French by benevol.app, for its audiences, in its group", () => {
    const [article, crumbs] = graphOf(docUnitJsonLd(unit, BASE, new Date("2026-10-03T12:00:00Z")))
    expect(article).toMatchObject({
      "@type": "TechArticle",
      url: `${BASE}/doc/presences-le-jour-j`,
      headline: unit.title,
      description: unit.summary,
      inLanguage: "fr",
      articleSection: docGroup("jour-j").title,
      audience: [{ "@type": "Audience", audienceType: "organisateurs" }, { "@type": "Audience", audienceType: "bénévoles" }],
      image: `${BASE}/og-image.png/doc/presences-le-jour-j`,
      author: { "@id": `${BASE}/#organization` },
      publisher: { "@id": `${BASE}/#organization` },
      dateModified: "2026-10-03T12:00:00.000Z",
    })
    // The breadcrumb the page draws: Documentation, the group, the unit.
    expect(crumbs.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Documentation", item: `${BASE}/doc` },
      { "@type": "ListItem", position: 2, name: "Le jour J", item: `${BASE}/doc#jour-j` },
      { "@type": "ListItem", position: 3, name: unit.title },
    ])
  })

  it("leaves dateModified out when the last change isn't known", () => {
    expect(graphOf(docUnitJsonLd(unit, BASE))[0]).not.toHaveProperty("dateModified")
  })

  it("never fakes a FAQ: no unit declares FAQPage (the FAQ units only link to their answers)", () => {
    for (const u of loadDocUnits()) expect(JSON.stringify(docUnitJsonLd(u, BASE)), u.slug).not.toContain("FAQPage")
  })
})

describe("jsonLdScript", () => {
  it("escapes what could close the script or break the line, and stays the same JSON", () => {
    const data = { a: "</script><!-- & -->", b: "ligne\u2028suivante\u2029fin" }
    const out = jsonLdScript(data)
    expect(out).not.toMatch(/[<>&\u2028\u2029]/)
    expect(JSON.parse(out)).toEqual(data)
  })
})
