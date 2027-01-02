// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { DOC_ROLE_INFO, docGroup, docGroupHref, type DocUnit } from "@/lib/doc-units"
import { AUDIENCE_INDEX_PATH, publicPage } from "@/lib/doc-pages"
import type { BlogPost } from "@/lib/blog"
import { isFrench } from "@/i18n/current"
import { docUnitHref } from "@/lib/doc-href"
import { localHref, siteFrame } from "@/lib/site-texts"
import { SITE_NAME, absoluteUrl, socialImagePath } from "@/lib/seo-metadata"
import { contactEmail, isHostedService, siteDomain } from "@/lib/site"

/**
 * The structured data (schema.org JSON-LD) of the public pages of the apex site. Every node is a
 * fact the page itself shows or the legal pages state: the publisher, the site, the application
 * (free, open source, a web application), the breadcrumb a page draws, a documentation unit as a
 * technical article. No price other than « free », no rating, no review: none is published. The
 * nodes share stable `@id`s on the apex home (`/#organization`, `/#website`, `/#application`), so
 * search engines tie every page to the same publisher. Pure: the base URL is passed in.
 */

export const REPOSITORY_URL = "https://github.com/pvollenweider/benevoles"
/** The hosted service's YouTube channel (its tutorials): the publisher's sameAs on that service only. */
export const YOUTUBE_CHANNEL_URL = "https://www.youtube.com/@benevolapp"
/** The hosted service's entry in a software directory: tells it apart from products with a close name. */
export const GETAPP_URL = "https://www.getapp.fr/software/2408397/benevol-app"
/** The public contact address (#760): null when the instance has none (src/lib/site.ts). */
export const CONTACT_EMAIL = contactEmail()
export const LICENSE_URL = "https://www.gnu.org/licenses/agpl-3.0.html"

export type JsonLdNode = Record<string, unknown>

const homeUrl = (base: string) => absoluteUrl(base, "/")
const idOf = (base: string, name: string) => ({ "@id": `${homeUrl(base)}#${name}` })

/** What the publisher is, true of every instance: it publishes the software, under its name. */
export const organizationDescription = () => siteFrame("data.publisher", { site: SITE_NAME })

/**
 * Said of the hosted service only: other organisations carry the word « benevol » in their name,
 * and answer engines mix them up with this software. `disambiguatingDescription` is schema.org's
 * field for that. Each node says what it is, in positive terms: the other organisations are named
 * once, on the citation page (/citer), never in the data of every page. No `alternateName`: the
 * name has one spelling (#1323).
 */
export const hostedOrganizationDisambiguation = () => siteFrame("data.publisherHosted", { domain: siteDomain() })
export const hostedApplicationDisambiguation = () => siteFrame("data.applicationHosted", { domain: siteDomain() })

/** The publisher: the instance, what it is, its logo, its contact (in French) and its code. */
export function organizationNode(base: string, hosted: boolean = isHostedService()): JsonLdNode {
  return {
    "@type": "Organization",
    ...idOf(base, "organization"),
    name: SITE_NAME,
    url: homeUrl(base),
    description: organizationDescription(),
    ...(hosted ? { disambiguatingDescription: hostedOrganizationDisambiguation() } : {}),
    logo: { "@type": "ImageObject", url: absoluteUrl(base, "/apple-icon.png"), width: 180, height: 180 },
    ...(CONTACT_EMAIL
      ? { email: CONTACT_EMAIL, contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CONTACT_EMAIL, availableLanguage: "fr" } }
      : {}),
    sameAs: hosted ? [REPOSITORY_URL, YOUTUBE_CHANNEL_URL, GETAPP_URL] : [REPOSITORY_URL],
  }
}

/** The language of the page that carries the data. */
const pageLanguage = () => (isFrench() ? "fr" : "en")

/** The site itself, published by the organization. */
export function websiteNode(base: string): JsonLdNode {
  return {
    "@type": "WebSite",
    ...idOf(base, "website"),
    url: homeUrl(base),
    name: SITE_NAME,
    inLanguage: pageLanguage(),
    publisher: idOf(base, "organization"),
  }
}

/** The application: a web application for organisations, free (price 0) and open source (AGPL). */
export function softwareApplicationNode(base: string, description: string, hosted: boolean = isHostedService()): JsonLdNode {
  return {
    "@type": "SoftwareApplication",
    ...idOf(base, "application"),
    name: SITE_NAME,
    url: homeUrl(base),
    description,
    ...(hosted ? { disambiguatingDescription: hostedApplicationDisambiguation() } : {}),
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    inLanguage: pageLanguage(),
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "CHF" },
    license: LICENSE_URL,
    image: absoluteUrl(base, "/og-image.png"),
    publisher: idOf(base, "organization"),
  }
}

/** The source code, linked to the application it builds. */
export function softwareSourceCodeNode(base: string): JsonLdNode {
  return {
    "@type": "SoftwareSourceCode",
    ...idOf(base, "code"),
    name: "benevoles",
    codeRepository: REPOSITORY_URL,
    programmingLanguage: "TypeScript",
    license: LICENSE_URL,
    targetProduct: idOf(base, "application"),
  }
}

export type Crumb = { name: string; path?: string }

/**
 * The breadcrumb of a page, as the page draws it (or as its place in the site reads, from the
 * home): every item but the last links to its page, the last one is the page itself.
 */
export function breadcrumbNode(base: string, pagePath: string, crumbs: readonly Crumb[]): JsonLdNode {
  return {
    "@type": "BreadcrumbList",
    "@id": `${absoluteUrl(base, pagePath)}#breadcrumb`,
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      ...(c.path ? { item: absoluteUrl(base, c.path) } : {}),
    })),
  }
}

/** A page of the site: its address, name, description, language, social card and last change when known. */
export function webPageNode(
  base: string,
  page: { path: string; name: string; description: string; type?: "WebPage" | "CollectionPage"; dateModified?: Date | null },
): JsonLdNode {
  const url = absoluteUrl(base, page.path)
  return {
    "@type": page.type ?? "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: page.name,
    description: page.description,
    inLanguage: pageLanguage(),
    isPartOf: idOf(base, "website"),
    publisher: idOf(base, "organization"),
    primaryImageOfPage: { "@type": "ImageObject", url: absoluteUrl(base, socialImagePath(page.path)), width: 1200, height: 630 },
    breadcrumb: { "@id": `${url}#breadcrumb` },
    ...(page.dateModified ? { dateModified: page.dateModified.toISOString() } : {}),
  }
}

/** A question and its answer, word for word as the page shows them. */
export type FaqItem = { question: string; answer: string }

/**
 * The FAQ a page shows, as a FAQPage: only ever built from the questions the page itself renders
 * (search engines ignore, or penalise, structured data the page does not show).
 */
export function faqPageNode(base: string, pagePath: string, faq: readonly FaqItem[]): JsonLdNode {
  return {
    "@type": "FAQPage",
    "@id": `${absoluteUrl(base, pagePath)}#faq`,
    inLanguage: pageLanguage(),
    mainEntity: faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
  }
}

/** A JSON-LD document of several nodes. */
export function jsonLdGraph(nodes: readonly JsonLdNode[]): JsonLdNode {
  return { "@context": "https://schema.org", "@graph": nodes }
}

/**
 * Where a public page sits under the home: its section (Documentation, the « Pour qui ? » index of
 * an audience page, #872), then itself.
 */
function publicPageCrumbs(path: string, title: string, audience = false): Crumb[] {
  const home = { name: siteFrame("data.home"), path: localHref("/") }
  if (path === "/doc") return [home, { name: siteFrame("card.documentation") }]
  if (path.startsWith("/doc/")) return [home, { name: siteFrame("card.documentation"), path: localHref("/doc") }, { name: title }]
  if (audience) return [home, { name: publicPage(AUDIENCE_INDEX_PATH).title, path: AUDIENCE_INDEX_PATH }, { name: title }]
  return [home, { name: title }]
}

/** The pages that present the application itself, so their structured data describes it too (its price, #950). */
const APPLICATION_PAGES: readonly string[] = ["/fonctionnalites", "/logiciel-planning-benevoles", "/tarifs", "/citer", "/logiciel-libre-benevoles"]

/**
 * The structured data of a public content page (src/lib/doc-pages.ts): the page, its breadcrumb,
 * the site and its publisher; the pages that present the application also describe it, and a page
 * with a visible FAQ passes its questions for a FAQPage. `modifiedAt` dates the page by its source
 * file's last commit (src/lib/doc-lastmod-load.ts, the sitemap's lastmod); unknown, no date.
 */
export function publicPageJsonLd(
  path: string,
  base: string,
  faq: readonly FaqItem[] = [],
  modifiedAt: (source: string) => Date | null = () => null,
): JsonLdNode {
  const page = publicPage(path)
  const pageNode = webPageNode(base, {
    path: page.path,
    name: page.metaTitle,
    description: page.metaDescription,
    type: path === "/doc" || path === "/blog" ? "CollectionPage" : "WebPage",
    dateModified: page.source ? modifiedAt(page.source) : null,
  })
  // The citation page (#1323) describes the application and its publisher, by the same @ids: it
  // says what to cite, not another software.
  if (path === "/citer") pageNode.about = [idOf(base, "application"), idOf(base, "organization")]
  const nodes: JsonLdNode[] = [
    pageNode,
    breadcrumbNode(base, page.path, publicPageCrumbs(path, page.title, page.audience)),
    websiteNode(base),
    organizationNode(base),
  ]
  if (APPLICATION_PAGES.includes(path)) nodes.push(softwareApplicationNode(base, page.metaDescription))
  if (faq.length > 0) nodes.push(faqPageNode(base, page.path, faq))
  return jsonLdGraph(nodes)
}

/**
 * The structured data of a documentation unit (#649): a technical article in French by
 * benevol.app, for its audiences, in its group, with its last change when known; and its
 * breadcrumb, the one the page draws (Documentation, the group, the unit).
 */
export function docUnitJsonLd(unit: DocUnit, base: string, dateModified?: Date | null): JsonLdNode {
  const path = docUnitHref(unit.slug)
  const url = absoluteUrl(base, path)
  const group = docGroup(unit.group)
  const article: JsonLdNode = {
    "@type": "TechArticle",
    "@id": `${url}#article`,
    url,
    mainEntityOfPage: url,
    headline: unit.title,
    description: unit.summary,
    inLanguage: pageLanguage(),
    articleSection: group.title,
    audience: unit.roles.map((role) => ({ "@type": "Audience", audienceType: DOC_ROLE_INFO[role].label })),
    image: absoluteUrl(base, socialImagePath(path)),
    author: idOf(base, "organization"),
    publisher: idOf(base, "organization"),
    isPartOf: idOf(base, "website"),
    ...(dateModified ? { dateModified: dateModified.toISOString() } : {}),
  }
  return jsonLdGraph([
    article,
    breadcrumbNode(base, path, [{ name: siteFrame("card.documentation"), path: localHref("/doc") }, { name: group.title, path: docGroupHref(group) }, { name: unit.title }]),
    websiteNode(base),
    organizationNode(base),
  ])
}

/**
 * The structured data of a blog post (#944): a BlogPosting in French by the site, published the
 * day the newsletter was sent and not changed since (its date is its last change, as in the
 * sitemap), with the title and summary the page shows, its image (its own or the site's card), and
 * its breadcrumb (Accueil, Blog, the post).
 */
export function blogPostJsonLd(post: Pick<BlogPost, "slug" | "title" | "summary" | "date" | "image">, base: string): JsonLdNode {
  const path = `/blog/${post.slug}`
  const url = absoluteUrl(base, path)
  const posting: JsonLdNode = {
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    url,
    mainEntityOfPage: url,
    headline: post.title,
    description: post.summary,
    datePublished: post.date,
    dateModified: post.date,
    inLanguage: pageLanguage(),
    image: absoluteUrl(base, post.image ?? "/og-image.png"),
    author: idOf(base, "organization"),
    publisher: idOf(base, "organization"),
    isPartOf: idOf(base, "website"),
  }
  return jsonLdGraph([
    posting,
    breadcrumbNode(base, path, [{ name: "Accueil", path: "/" }, { name: "Blog", path: "/blog" }, { name: post.title }]),
    websiteNode(base),
    organizationNode(base),
  ])
}

/** A practical guide (#1258): an article, modified the day it was last checked, under /ressources. */
export function ressourceJsonLd(guide: { slug: string; title: string; summary: string; updated: string }, base: string): JsonLdNode {
  const path = `/ressources/${guide.slug}`
  const url = absoluteUrl(base, path)
  const article: JsonLdNode = {
    "@type": "Article",
    "@id": `${url}#article`,
    url,
    mainEntityOfPage: url,
    headline: guide.title,
    description: guide.summary,
    dateModified: guide.updated,
    inLanguage: pageLanguage(),
    image: absoluteUrl(base, "/og-image.png"),
    author: idOf(base, "organization"),
    publisher: idOf(base, "organization"),
    isPartOf: idOf(base, "website"),
  }
  return jsonLdGraph([
    article,
    breadcrumbNode(base, path, [{ name: "Accueil", path: "/" }, { name: "Ressources", path: "/ressources" }, { name: guide.title }]),
    websiteNode(base),
    organizationNode(base),
  ])
}

/**
 * JSON for a <script type="application/ld+json">: « < », « > » and « & » escaped, so the data can
 * never close the element or open a comment, and the two line separators JavaScript reads as line
 * ends, so the script stays one valid line.
 */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029")
}
