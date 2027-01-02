import type { Metadata } from "next"
import type { ReactNode } from "react"
import SiteLink from "@/components/public/SiteLink"
import { DOC_GUIDES, publicPage, publicPageMetadata } from "@/lib/doc-pages"
import { loadGuides } from "@/lib/guides"
import { siteGuides } from "@/lib/guide-texts"
import { localHref } from "@/lib/site-texts"
import { docUnitHref } from "@/lib/doc-href"
import { docQuickstartUnit } from "@/lib/doc-quickstart"
import { apexBaseUrl } from "@/lib/urls"
import { publicPageJsonLd } from "@/lib/structured-data"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import JsonLd from "@/components/public/JsonLd"
import DocUnitIndex from "@/components/public/DocUnitIndex"
import DocFrame from "@/components/public/DocFrame"
import { SITE_NAME } from "@/lib/seo-metadata"

export function generateMetadata(): Metadata {
  return publicPageMetadata("/doc", apexBaseUrl())
}

/** A tag of a sentence of the catalogue that is a link. */
const linkTo = (href: string) => function link(text: ReactNode) {
  return <SiteLink href={href}>{text}</SiteLink>
}

// The guides come from one registry (src/lib/doc-pages.ts), shared with the navigation and the
// sitemap: a new guide is added there once. Then every documentation unit (#649, content/guide/), by
// group; a group's heading is the target of a unit's breadcrumb (/doc#<group>).
export default function DocIndexPage() {
  const units = loadGuides()
  const quickstart = docQuickstartUnit(units)
  return (
    <DocFrame>
      <JsonLd data={publicPageJsonLd("/doc", apexBaseUrl(), [], loadDocLastmod())} />
      <h1>{siteGuides("documentation")}</h1>
      <p>{siteGuides("home.guides", { count: DOC_GUIDES.length, site: SITE_NAME })}</p>
      <ul>
        {DOC_GUIDES.map(({ path }) => publicPage(path)).map((g) => (
          <li key={g.path}>{siteGuides.rich("home.guide", { title: g.title, summary: g.summary, link: linkTo(g.path) })}</li>
        ))}
      </ul>
      {quickstart && (
        <p>
          {siteGuides.rich("home.start", { title: quickstart.title, link: linkTo(docUnitHref(quickstart.slug)) })}{" "}
          {quickstart.summary}
        </p>
      )}
      <p>
        {siteGuides.rich("home.discover", {
          site: SITE_NAME,
          features: linkTo(localHref("/fonctionnalites")),
          videos: linkTo("/videos"),
          all: linkTo("/fonctionnalites/toutes"),
          news: linkTo("/nouveautes"),
        })}
      </p>
      <DocUnitIndex units={units} />
    </DocFrame>
  )
}
