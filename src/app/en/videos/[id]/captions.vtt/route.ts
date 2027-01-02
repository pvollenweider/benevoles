// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { loadSiteVideos, englishVideo } from "@/lib/video-languages"
import { webVtt } from "@/lib/video-captions"

/**
 * The English subtitles of a video (#1981), written from its translated narration: the French ones
 * are published with the video. Under `/en`, so closed with the rest of the English site.
 */
export const dynamic = "force-dynamic"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const video = loadSiteVideos("en").find((v) => v.id === id)
  const english = video ? englishVideo(video.slug) : null
  if (!english) return new Response(null, { status: 404 })
  return new Response(webVtt(english.segments), { headers: { "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "private, max-age=3600" } })
}
