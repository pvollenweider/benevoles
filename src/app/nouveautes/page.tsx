// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { publicPage, publicPageMetadata } from "@/lib/doc-pages"
import { SITE_NAME, seoMetadata, socialImagePath } from "@/lib/seo-metadata"
import { parseReleaseVersion, releasePath } from "@/lib/changelog-versions"
import { renderChangelog } from "@/lib/public-content"
import { apexBaseUrl } from "@/lib/urls"
import { publicPageJsonLd, REPOSITORY_URL } from "@/lib/structured-data"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import JsonLd from "@/components/public/JsonLd"
import ReleaseNotes from "@/components/public/ReleaseNotes"

type Props = { searchParams: Promise<{ version?: string | string[] }> }

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const base = apexBaseUrl()
  const meta = publicPageMetadata("/nouveautes", base)
  const versions = renderChangelog().map((r) => r.version)
  const version = parseReleaseVersion((await searchParams).version, versions)
  if (!version || version === versions[0]) return meta
  // Another version is its own page: its own title, its own canonical address, the page's social card.
  const page = publicPage("/nouveautes")
  return seoMetadata({
    base,
    path: releasePath(version, versions),
    title: `${page.metaTitle} : version ${version}`,
    description: page.metaDescription,
    type: "website",
    imageAlt: `${page.title}, ${SITE_NAME}`,
    imagePath: socialImagePath(page.path),
  })
}

// What changed, version by version (#757), rendered from CHANGELOG.md, its only copy: released
// versions only, public sections only (src/lib/changelog.ts). Nothing here duplicates it. One
// version at a time, the latest unless `?version=` asks for another (src/lib/changelog-versions.ts);
// a version that does not exist is a 404.
export default async function ReleaseNotesPage({ searchParams }: Props) {
  const releases = renderChangelog()
  const versions = releases.map((r) => r.version)
  const version = parseReleaseVersion((await searchParams).version, versions)
  if (version === null && versions.length > 0) notFound()
  const release = releases.find((r) => r.version === version) ?? null
  return (
    <>
      <JsonLd data={publicPageJsonLd("/nouveautes", apexBaseUrl(), [], loadDocLastmod())} />
      <ReleaseNotes
        release={release}
        allVersions={releases.map((r) => ({ version: r.version, dateLabel: r.dateLabel }))}
        fullChangelogUrl={`${REPOSITORY_URL}/blob/main/CHANGELOG.md`}
      />
    </>
  )
}
