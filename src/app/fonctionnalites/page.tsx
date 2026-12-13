import type { Metadata } from "next"
import { publicPageMetadata } from "@/lib/doc-pages"
import { publicPageJsonLd } from "@/lib/structured-data"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import JsonLd from "@/components/public/JsonLd"
import FeaturesPage from "@/components/public/FeaturesPage"
import { pagePicture } from "@/components/public/PagePictures"
import { sectionPicture } from "@/components/public/SectionPictures"
import { featuresPageFaq, renderFeaturesPage } from "@/lib/public-content"
import { apexBaseUrl } from "@/lib/urls"
import { env } from "@/lib/env"

// Rendered per request (#645): its stills and video players depend on VIDEO_MEDIA_BASE_URL, only
// set in the running container, so a page prerendered by `next build` would never show them.
export const dynamic = "force-dynamic"

export function generateMetadata(): Metadata {
  return publicPageMetadata("/fonctionnalites", apexBaseUrl())
}

// Rendered from the repo's FEATURES.md, the only copy of this content (AGENTS.md), laid out by
// src/lib/features-page.ts: editing that file changes this page, nothing here duplicates it.
export default function Page() {
  const page = renderFeaturesPage(env.VIDEO_MEDIA_BASE_URL)
  return (
    <>
      {/* The page, its breadcrumb, the application it presents and its FAQ (#951), the questions
          the page renders (src/lib/structured-data.ts). */}
      <JsonLd data={publicPageJsonLd("/fonctionnalites", apexBaseUrl(), featuresPageFaq(page), loadDocLastmod())} />
      <FeaturesPage page={page} picture={pagePicture("/fonctionnalites")} sectionArt={(sectionId) => sectionPicture("/fonctionnalites", sectionId)} fullList={{ lead: "Vous cherchez une fonction précise ?", label: "Toutes les fonctionnalités, une par ligne", href: "/fonctionnalites/toutes" }} />
    </>
  )
}
