import type { Metadata } from "next"
import { publicPage, publicPageMetadata } from "@/lib/doc-pages"
import { publicPageJsonLd } from "@/lib/structured-data"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import JsonLd from "@/components/public/JsonLd"
import FeaturesPage from "@/components/public/FeaturesPage"
import { pagePicture } from "@/components/public/PagePictures"
import { sectionArt } from "@/components/public/section-art"
import { featuresPageFaq, renderFeaturesPage } from "@/lib/public-content"
import { apexBaseUrl } from "@/lib/urls"
import { env } from "@/lib/env"
import { isFrench } from "@/i18n/current"
import { siteFrame } from "@/lib/site-texts"

// Rendered per request (#645): its stills and video players depend on VIDEO_MEDIA_BASE_URL, only
// set in the running container, so a page prerendered by `next build` would never show them.
export const dynamic = "force-dynamic"

export function generateMetadata(): Metadata {
  return publicPageMetadata("/fonctionnalites", apexBaseUrl())
}

// Rendered from the repo's FEATURES.md, the only copy of this content (AGENTS.md), laid out by
// src/lib/features-page.ts: editing that file changes this page, nothing here duplicates it.
export default function Page() {
  const { source, title } = publicPage("/fonctionnalites")
  const page = renderFeaturesPage(env.VIDEO_MEDIA_BASE_URL, source ?? undefined, title)
  return (
    <>
      {/* The page, its breadcrumb, the application it presents and its FAQ (#951), the questions
          the page renders (src/lib/structured-data.ts). */}
      <JsonLd data={publicPageJsonLd("/fonctionnalites", apexBaseUrl(), featuresPageFaq(page), loadDocLastmod())} />
      <FeaturesPage page={page} picture={pagePicture("/fonctionnalites")} sectionArt={sectionArt("/fonctionnalites", page)} fullList={{ lead: siteFrame("content.fullListLead"), label: `${siteFrame("content.fullList")}${isFrench() ? "" : siteFrame("frenchOnly")}`, href: "/fonctionnalites/toutes" }} />
    </>
  )
}
