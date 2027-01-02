// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { env } from "@/lib/env"
import { apexBaseUrl } from "@/lib/urls"
import { englishSiteOpen } from "@/i18n/published-languages"
import { inLanguage } from "@/i18n/language-scope"
import { DEFAULT_LOCALE, ENGLISH } from "@/i18n/locales"
import { loadSiteVideos } from "@/lib/video-languages"
import type { Video } from "@/lib/video-catalog"
import { loadDocLastmod } from "@/lib/doc-lastmod-load"
import { lastModifiedDay, VIDEO_PAGE_SOURCES, type VideoSeoContext } from "@/lib/video-seo"

/**
 * The base URLs of the video library's SEO (src/lib/video-seo.ts), read per request (server
 * only). `env.NEXT_PUBLIC_APP_URL` is parsed from the running container's environment: unlike a
 * literal `process.env.NEXT_PUBLIC_…` (what `apexBaseUrl()` reads), it is not frozen into the
 * bundle at `next build`, where it is unset, so a canonical URL never says localhost in production.
 * The pages' own last change comes from doc-lastmod.json (written at deploy), for the sitemaps' lastmod.
 */
export function videoSeoContext(): VideoSeoContext {
  const modifiedAt = loadDocLastmod()
  return {
    siteBase: env.NEXT_PUBLIC_APP_URL ?? apexBaseUrl(),
    mediaBaseUrl: env.VIDEO_MEDIA_BASE_URL,
    pagesModifiedAt: {
      library: lastModifiedDay(VIDEO_PAGE_SOURCES.library, modifiedAt),
      video: lastModifiedDay(VIDEO_PAGE_SOURCES.video, modifiedAt),
    },
  }
}

/**
 * What a sitemap says of the videos, in French, then in English once that site is open (#1981):
 * whoever asks for it, whatever their language.
 */
export const inSiteLanguages = <T>(write: (videos: Video[], ctx: VideoSeoContext) => T[]): T[] =>
  ([DEFAULT_LOCALE, ...(englishSiteOpen() ? [ENGLISH] as const : [])] as const).flatMap((language) => inLanguage(language, () => write(loadSiteVideos(), videoSeoContext())))
