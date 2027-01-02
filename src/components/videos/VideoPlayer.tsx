"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { LANGUAGE_NAMES } from "@/i18n/locales"
import { siteLanguage } from "@/i18n/site-paths"
import { useEffect, useId, useRef, useState } from "react"
import { announce } from "@/lib/announce"
import { focusFirstAvailableNextFrame } from "@/lib/focus-return"
import { consumeAutoplayIntent, shouldAutoplay } from "@/lib/video-autoplay"
import type { VideoMediaUrls } from "@/lib/video-catalog"
import { VIDEO_CROSS_ORIGIN } from "@/lib/video-cors"
import { frameOrDefault, type VideoFrame } from "@/lib/video-frame"
import { videoPlayerTexts } from "@/lib/video-player-texts"
import { currentLocale, isFrench } from "@/i18n/current"

/**
 * The detail page's player (#644). `mediaUrls` is `null` without `VIDEO_MEDIA_BASE_URL` — no
 * network probe happens server-side either way (src/lib/video-catalog.ts `videoMediaUrls`): when
 * a URL is built but the specific render doesn't actually exist, the browser's own `onError`
 * catches it here and falls back to the same "Vidéo bientôt disponible" message, client-side only.
 *
 * `crossOrigin="anonymous"` (#644 owner decision): the media comes from a separate origin
 * (medias.benevol.app) — required for the `<track>` captions to load under CORS. The media host
 * must send `Access-Control-Allow-Origin` (videos/README.md, docs/configuration.md).
 * The poster is fetched in that same mode: /videos/[id] preloads it with the same constant
 * (src/lib/video-cors.ts).
 *
 * Accessibility (#644 review): a native `<video>` that errors silently drops focus with nothing
 * announced. The fallback is always announced through a status region (src/lib/announce.ts
 * pattern); focus only moves to it when focus was actually on the player at the moment it failed
 * (`focusFirstAvailableNextFrame`, src/lib/focus-return.ts) — otherwise focus is left untouched,
 * wherever it is on the page.
 *
 * Autoplay (#644 owner decision): with sound, no `autoplay` attribute (that would also fire on a
 * reload) — src/lib/video-autoplay.ts's `shouldAutoplay` decides from the session's navigation
 * intent (set by AutoplayLink.tsx, consumed here once on mount) and `prefers-reduced-motion`; on
 * yes, `video.play()` is called directly and a rejection (the browser's own autoplay policy) is
 * swallowed — the player just waits for Play, nothing breaks. A documentation unit's inline
 * player (DocVideoInline.tsx) passes `galleryAutoplay={false}`: it ignores the session's intent and
 * starts playback itself from the reader's click on « Voir la vidéo ».
 *
 * Reserved box (#773): the wrapper, the `<video>` (CSS `aspect-ratio` plus `width`/`height`
 * attributes) and the fallback all take the frame's ratio (src/lib/video-frame.ts, 16:9 when
 * unknown) from the first paint, so neither the metadata, the poster, the captions track nor a
 * swap to the fallback moves what follows. The poster's preload is the page's job (only the
 * detail page, where it is the largest element: src/app/videos/[id]/page.tsx).
 *
 * On an English page (#1981) the video is the same, spoken and filmed in French: a sentence above it
 * says so (or the page's own, whose id is `describedBy`), and its English subtitles are shown from
 * the start, since they carry what the voice says. The French ones stay in the captions menu.
 */
export default function VideoPlayer({
  title,
  mediaUrls,
  galleryAutoplay = true,
  frame,
  describedBy,
}: {
  title: string
  mediaUrls: VideoMediaUrls | null
  galleryAutoplay?: boolean
  /** The frame's size in pixels (videos/renders.json); 16:9 when missing. */
  frame?: VideoFrame
  /** The id of the sentence on the video's language, when the page writes it elsewhere. */
  describedBy?: string
}) {
  const [failed, setFailed] = useState(false)
  const [statusText, setStatusText] = useState("")
  const videoRef = useRef<HTMLVideoElement>(null)
  const fallbackRef = useRef<HTMLDivElement>(null)
  const focusWasOnPlayerRef = useRef(false)

  function handleError() {
    focusWasOnPlayerRef.current = document.activeElement === videoRef.current
    setFailed(true)
  }

  useEffect(() => {
    if (!failed) return
    announce(setStatusText, videoPlayerTexts("soon"))
    if (focusWasOnPlayerRef.current) focusFirstAvailableNextFrame([fallbackRef.current])
  }, [failed])

  useEffect(() => {
    if (!galleryAutoplay) return
    // Read once, on mount, regardless of whether a video is actually available here — a flag set
    // for a video with no render yet must not leak into autoplaying a later page in the session.
    const fromGallery = consumeAutoplayIntent()
    const reducedMotion = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (mediaUrls && shouldAutoplay({ fromGallery, reducedMotion })) {
      videoRef.current?.play().catch(() => {
        // Browser autoplay policy refused it (no recent user gesture, etc.): the player is left
        // exactly as a normal, paused player — Play still works.
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const unavailable = !mediaUrls || failed
  const { width, height } = frameOrDefault(frame)
  const aspectRatio = `${width} / ${height}`
  const noteId = useId()
  const note = !describedBy && !isFrench() && !unavailable

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">{statusText}</div>
      {note && <p id={noteId} className="mb-3 max-w-[70ch] text-sm text-gray-700 dark:text-gray-300">{videoPlayerTexts("language")}</p>}
      {/* A portrait capture (a phone screen) never grows taller than the screen: its width is capped
          so that its height stays within 80vh, controls in view, ratio kept. */}
      <div className="mx-auto w-full" style={{ aspectRatio, maxWidth: height > width ? `min(100%, calc(80vh * ${width} / ${height}))` : undefined }}>
        {unavailable ? (
          <div
            ref={fallbackRef}
            tabIndex={-1}
            className="h-full w-full bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl flex items-center justify-center focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"
          >
            <p className="text-sm text-gray-600 dark:text-gray-300">{videoPlayerTexts("soon")}</p>
          </div>
        ) : (
          <video
            ref={videoRef}
            controls
            tabIndex={0}
            crossOrigin={VIDEO_CROSS_ORIGIN}
            preload="metadata"
            // Only set when the poster was generated (videos/renders.json): never a broken image.
            poster={mediaUrls.poster}
            aria-label={title}
            aria-describedby={describedBy ?? (note ? noteId : undefined)}
            width={width}
            height={height}
            className="block h-full w-full rounded-2xl border border-gray-200 dark:border-gray-700 bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"
            style={{ aspectRatio }}
            onError={handleError}
          >
            <source src={mediaUrls.video} type="video/mp4" />
            {/* In French, off by default (owner decision): still selectable from the native controls'
                captions menu, WCAG 1.2.2 is met either way: a full transcript always follows the
                player, in a closed <details> that stays in the DOM (video page and documentation
                unit alike, DocVideoInline.tsx). */}
            <track kind={isFrench() ? "captions" : "subtitles"} srcLang={siteLanguage(currentLocale())} label={videoPlayerTexts("captions")} src={mediaUrls.captions} default={!isFrench()} />
            {mediaUrls.frenchCaptions && <track kind="captions" srcLang="fr" label={LANGUAGE_NAMES.fr} src={mediaUrls.frenchCaptions} />}
          </video>
        )}
      </div>
    </>
  )
}
