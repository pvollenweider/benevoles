// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { filterPublishedVideos, toGalleryVideo, VIDEO_LIBRARY_PUBLIC_ONLY } from "@/lib/video-catalog"
import { withLanguageAlternates } from "@/lib/english-pages"
import { loadSiteVideos } from "@/lib/video-languages"
import { siteVideos } from "@/lib/video-texts"
import { serializeJsonLd, VIDEO_LIBRARY_PATH, videoLibraryJsonLd, videoLibraryMetadata } from "@/lib/video-seo"
import { videoSeoContext } from "@/lib/video-seo-context"
import VideoGallery from "@/components/videos/VideoGallery"
import SiteLink from "@/components/public/SiteLink"
import { SITE_NAME } from "@/lib/seo-metadata"
import { isHostedService } from "@/lib/site"

// Rendered per request: whether the videos can be played (and so indexed) depends on
// VIDEO_MEDIA_BASE_URL, and the canonical URL on NEXT_PUBLIC_APP_URL, both only set in the running
// container (same reason as /videos/[id]).
export const dynamic = "force-dynamic"

// Also the page of /en/videos (#1981), whose texts follow the language the proxy gives it.
// Public and indexed (owner decision, 2026-10-07): linked from the site footer, the documentation
// index and /fonctionnalites, listed in /video-sitemap.xml (src/lib/video-seo.ts).
export function generateMetadata(): Metadata {
  const ctx = videoSeoContext()
  return withLanguageAlternates(videoLibraryMetadata(loadSiteVideos(), ctx), ctx.siteBase, VIDEO_LIBRARY_PATH)
}

export default function VideosPage() {
  const videos = filterPublishedVideos(loadSiteVideos(), VIDEO_LIBRARY_PUBLIC_ONLY)
  const jsonLd = videoLibraryJsonLd(videos, videoSeoContext())

  return (
    <div className="space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">{siteVideos("library.name")}</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          {siteVideos("library.intro", { count: videos.length, site: SITE_NAME })}
        </p>
        {/* The training path (/se-former) is a page of the hosted service only. */}
        {isHostedService() && (
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
            {siteVideos.rich("library.path", {
              link: (chunks) => <SiteLink href="/se-former" className="text-blue-600 dark:text-blue-400 underline rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400">{chunks}</SiteLink>,
            })}
          </p>
        )}
      </div>
      <VideoGallery videos={videos.map(toGalleryVideo)} />
    </div>
  )
}
