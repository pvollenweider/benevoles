// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import type { Metadata } from "next"
import type { ReactNode } from "react"
import { notFound, permanentRedirect, redirect } from "next/navigation"
import { preload } from "react-dom"
import { posterPreloadOptions } from "@/lib/video-cors"
import {
  relatedVideos,
  pageMediaUrls,
  audienceLabel,
  formatDuration,
  levelLabel,
  themeLabel,
  type Video,
} from "@/lib/video-catalog"
import { loadVideoCatalog } from "@/lib/video-catalog-load"
import { currentLocale, isFrench } from "@/i18n/current"
import { englishPathOf } from "@/i18n/site-paths"
import { withLanguageAlternates } from "@/lib/english-pages"
import { localHref } from "@/lib/site-texts"
import { englishVideo, loadSiteVideos } from "@/lib/video-languages"
import { siteVideos } from "@/lib/video-texts"
import { videoFrame } from "@/lib/video-frame"
import { env } from "@/lib/env"
import { serializeJsonLd, videoDetailMetadata, videoJsonLd } from "@/lib/video-seo"
import { videoSeoContext } from "@/lib/video-seo-context"
import SiteLink from "@/components/public/SiteLink"
import VideoPlayer from "@/components/videos/VideoPlayer"
import AutoplayLink from "@/components/videos/AutoplayLink"
import VideoFeedback from "@/components/videos/VideoFeedback"
import { FROM_DOC_FRAGMENT, isLegacyFromDoc, LEGACY_FROM_DOC_PARAM } from "@/lib/video-feedback"
import FreshnessNote from "@/components/public/FreshnessNote"

type Params = { id: string }
type SearchParams = Record<string, string | string[] | undefined>

// The stable id (e.g. EVENT_CREATE_BLANK) is canonical; the manifest slug (event-create-blank)
// also resolves here and redirects to the id (#644 owner decision — one canonical URL per video,
// so links and analytics never split between the two). Permanently (308, #759): a temporary 307
// tells search engines the alias may come back, so they keep both addresses.
function findVideo(catalog: Video[], param: string): { video: Video | null; isSlug: boolean } {
  const byId = catalog.find((v) => v.id === param)
  if (byId) return { video: byId, isSlug: false }
  const bySlug = catalog.find((v) => v.slug === param)
  return { video: bySlug ?? null, isSlug: true }
}

// Rendered per request, not at build time: the media base URL (VIDEO_MEDIA_BASE_URL) is only set in
// the running container's environment, so a page prerendered during `next build` froze « Vidéo
// bientôt disponible » for every video (seen in production). The catalogue itself is read from
// disk and is cheap.
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { id } = await params
  const { video } = findVideo(loadSiteVideos(), id)
  if (!video) return { robots: { index: false, follow: false } }
  // Indexed only when published with a render to play (src/lib/video-seo.ts); canonical is always
  // the absolute /videos/<ID>, without the `#doc` fragment and for the slug alias too.
  const ctx = videoSeoContext()
  const french = `/videos/${video.id}`
  return withLanguageAlternates(videoDetailMetadata(video, ctx), ctx.siteBase, french, englishVideo(video.slug) ? englishPathOf(french) : null)
}

export default async function VideoDetailPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<SearchParams> }) {
  const { id } = await params
  // Reading context of the « utile ? » answer (#646): a guide links here with the fragment `#doc`
  // (#645), read by VideoFeedback in the browser; the video library otherwise. A fragment survives
  // the slug → id redirect by itself. The former `?from=doc`, still in shared and crawled links, is
  // sent to the video's one URL with the fragment, so the variant URL leaves the index.
  const legacyFromDoc = isLegacyFromDoc((await searchParams)[LEGACY_FROM_DOC_PARAM])
  const catalog = loadSiteVideos()
  const { video, isSlug } = findVideo(catalog, id)
  if (!video) {
    // Not translated (#1981): its French page, never an error.
    const french = isFrench() ? null : findVideo(loadVideoCatalog(), id).video
    if (french) redirect(`/videos/${french.id}`)
    notFound()
  }
  if (isSlug || legacyFromDoc) permanentRedirect(`${localHref(`/videos/${video.id}`)}${legacyFromDoc ? `#${FROM_DOC_FRAGMENT}` : ""}`)

  const mediaUrls = pageMediaUrls(video, env.VIDEO_MEDIA_BASE_URL)
  // The poster is this page's largest element (#773, Lighthouse LCP): `<video>` has no
  // `fetchpriority`, so a high-priority image preload (sent by Next.js as a `Link` response header)
  // starts it with the response, before the HTML is parsed. Same request as the poster's own, in the
  // player's CORS mode (src/lib/video-cors.ts), so it is downloaded once. Only here: a documentation
  // unit mounts its player on the reader's click.
  if (mediaUrls?.poster) preload(mediaUrls.poster, posterPreloadOptions())
  const jsonLd = videoJsonLd(video, videoSeoContext())
  const related = relatedVideos(video, catalog)
  const updatedAtLabel = dateText(new Date(`${video.updatedAt}T00:00:00Z`), currentLocale(), { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })

  const viewer = video.manifest.viewer

  return (
    <div className="space-y-10">
      {/* VideoObject + BreadcrumbList, only for an indexed video; « < » escaped (serializeJsonLd). */}
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />}
      <div>
        <SiteLink href={localHref("/videos")} className="text-sm text-blue-600 dark:text-blue-400 hover:underline rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400">← {siteVideos("library.name")}</SiteLink>
      </div>

      {/* The player comes right under the title (watch page): Google indexed these pages with the
          video as « contenu complémentaire » while the description and the text sections came first
          or around it. The text stays on the page, after the video or in disclosures. */}
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">{video.title}</h1>
        <VideoPlayer title={video.title} mediaUrls={mediaUrls} frame={videoFrame(video)} />
        <div>
          <p className="max-w-[70ch] text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{video.description}</p>
          <FreshnessNote dates={video.freshness} subject="video" className="mt-2" />
        </div>
      </div>

      <VideoFeedback videoId={video.id} revision={video.revision} audience={video.audience} context="masterclass" />

      {/* Viewer-facing content (#644 owner feedback): what the video explains, written from its
          narration — never the internal editorial script (Utilité/Démonstration/Résultat
          visible/Points d'attention), which is production material and isn't shown here. */}
      <section aria-labelledby="video-summary-heading" className="space-y-2">
        <h2 id="video-summary-heading" className="text-sm font-semibold text-gray-900 dark:text-gray-100">{siteVideos("page.summary")}</h2>
        <p className="max-w-[70ch] text-sm text-gray-600 dark:text-gray-400 leading-relaxed">{viewer.summary}</p>
      </section>

      {/* One visible heading for the group, plain-text summaries (accessibility review): a heading
          inside <summary> is dropped by some screen readers, and a heading above each summary would
          read the same label twice. Closed by default, still in the DOM, reachable by keyboard and
          screen reader. The transcript comes from the manifest's segments, committed to the repo. */}
      <section aria-labelledby="video-more-heading" className="space-y-3">
        <h2 id="video-more-heading" className="text-sm font-semibold text-gray-900 dark:text-gray-100">{siteVideos("page.more")}</h2>
        <Disclosure label={siteVideos("page.steps", { count: viewer.steps.length })}>
          <ol className="mt-3 max-w-[70ch] list-decimal list-inside space-y-1.5 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
            {viewer.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </Disclosure>
        <Disclosure label={siteVideos("page.remember", { count: viewer.remember.length })}>
          <ul className="mt-3 max-w-[70ch] list-disc list-inside space-y-1.5 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
            {viewer.remember.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Disclosure>
        <Disclosure label={siteVideos("page.transcript")}>
          <div className="mt-3 max-w-[70ch] text-sm text-gray-600 dark:text-gray-400 leading-relaxed space-y-3">
            {video.manifest.segments.map((segment) => (
              <p key={segment.id}>{segment.transcript}</p>
            ))}
          </div>
        </Disclosure>
      </section>

      {/* Named for heading navigation, so these details don't read as part of « Pour aller plus loin ». */}
      <section aria-labelledby="video-about-heading" className="space-y-4">
        <h2 id="video-about-heading" className="sr-only">{siteVideos("page.about")}</h2>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">{siteVideos("page.duration")}</dt>
            <dd className="text-gray-800 dark:text-gray-200">{formatDuration(video.durationMs)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">{siteVideos("filters.level")}</dt>
            <dd className="text-gray-800 dark:text-gray-200">{levelLabel(video.level)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">{siteVideos("filters.audience")}</dt>
            <dd className="text-gray-800 dark:text-gray-200">{video.audience.map(audienceLabel).join(", ")}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">{siteVideos("page.feature")}</dt>
            <dd className="text-gray-800 dark:text-gray-200">{video.feature}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">{siteVideos("page.updated")}</dt>
            <dd className="text-gray-800 dark:text-gray-200">{updatedAtLabel}</dd>
          </div>
        </dl>

        <div className="flex flex-wrap gap-1.5">
          {video.themes.map((t) => (
            <span key={t} className="inline-flex items-center rounded-full border border-transparent bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 text-xs font-medium px-2 py-0.5">{themeLabel(t)}</span>
          ))}
          {video.tags.map((t) => (
            <span key={t} className="inline-flex items-center rounded-full border border-transparent bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200 text-xs font-medium px-2 py-0.5">{t}</span>
          ))}
          {!video.published && (
            <span className="inline-flex items-center rounded-full border border-transparent bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200 text-xs font-medium px-2 py-0.5">{siteVideos("soon")}</span>
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section aria-labelledby="video-related-heading">
          <h2 id="video-related-heading" className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">{siteVideos("page.related")}</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {related.map((r) => (
              <li key={r.id}>
                <AutoplayLink href={localHref(`/videos/${r.id}`)} className="block bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-4 hover:border-blue-200 dark:hover:border-blue-700 hover:shadow-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400">
                  <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">{r.title}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400 mt-0.5">{formatDuration(r.durationMs)}</span>
                </AutoplayLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

// A closed-by-default disclosure: the native <details> exposes its state, the ▸ marker is decorative,
// and Safari's own triangle is hidden (list-none alone doesn't remove it).
function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-semibold text-gray-900 dark:text-gray-100 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400">
        <span aria-hidden="true" className="inline-block mr-1 transition-transform group-open:rotate-90 motion-reduce:transition-none">▸</span>
        {label}
      </summary>
      {children}
    </details>
  )
}
