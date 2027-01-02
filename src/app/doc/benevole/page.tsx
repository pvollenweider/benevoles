import type { Metadata } from "next"
import { publicPage, publicPageMetadata } from "@/lib/doc-pages"
import { loadGuides } from "@/lib/guides"
import { renderPublicSource } from "@/lib/public-content"
import { apexBaseUrl } from "@/lib/urls"
import { publicPageJsonLd } from "@/lib/structured-data"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import JsonLd from "@/components/public/JsonLd"
import { env } from "@/lib/env"
import RoleGuide from "../RoleGuide"

// Rendered per request, like the units it lists (src/app/doc/[slug]/page.tsx).
export const dynamic = "force-dynamic"

export function generateMetadata(): Metadata {
  return publicPageMetadata("/doc/benevole", apexBaseUrl())
}

// The volunteers' guide (#649, src/app/doc/RoleGuide.tsx): the welcome from the repo's own
// GUIDE_BENEVOLE.md (source of truth, also readable on GitHub), then the frequent questions and the
// index of its units; old /doc/benevole#<anchor> links are followed to their unit.
export default function DocBenevolePage() {
  const page = publicPage("/doc/benevole")
  const { title, html } = renderPublicSource(page.source!, page.title, env.VIDEO_MEDIA_BASE_URL)
  return (
    <>
      <JsonLd data={publicPageJsonLd("/doc/benevole", apexBaseUrl(), [], loadDocLastmod())} />
      <RoleGuide role="benevole" units={loadGuides()} title={title} html={html} />
    </>
  )
}
