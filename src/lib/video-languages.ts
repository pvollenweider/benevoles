// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import fs from "fs"
import path from "path"
import { currentLocale, isFrench } from "@/i18n/current"
import type { AppLocale } from "@/i18n/locales"
import type { Video } from "@/lib/video-catalog"
import { loadVideoCatalog, videosRoot } from "@/lib/video-catalog-load"
import { englishTagsSchema, englishVideoSchema, type EnglishVideo } from "@/lib/video-catalog-schema"

/**
 * The videos in the language of the page (#1981), server-only. They are spoken and filmed in French
 * once; `videos/en/<slug>.json` holds what an English page says of one (title, summary, steps) and
 * its translated narration, with the time of each part: the transcript, and the subtitles that
 * `/en/videos/<ID>/captions.vtt` writes. A video without that file is not on the English pages.
 */
const englishFile = (name: string) => path.join(videosRoot, "en", `${name}.json`)
const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, "utf8"))

/** The English file of a video, or null when it is not translated. */
export function englishVideo(slug: string): EnglishVideo | null {
  const file = englishFile(slug)
  return fs.existsSync(file) ? englishVideoSchema.parse(readJson(file)) : null
}

function inEnglish(video: Video, tags: Readonly<Record<string, string>>): Video | null {
  const english = englishVideo(video.slug)
  if (!english) return null
  const { title, description, feature, viewer, segments } = english
  const spoken = new Map(segments.map((s) => [s.id, s.text]))
  return {
    ...video,
    title,
    description,
    feature,
    tags: [...new Set(video.tags.map((tag) => tags[tag] ?? tag))],
    manifest: { ...video.manifest, title, description, viewer, segments: video.manifest.segments.map((s) => ({ ...s, transcript: spoken.get(s.id) ?? s.transcript })) },
  }
}

let keptEnglish: Video[] | null = null

/** The catalogue as the pages of this language show it. */
export function loadSiteVideos(locale: AppLocale = currentLocale()): Video[] {
  if (isFrench(locale)) return loadVideoCatalog()
  // The files are in the image, as the catalogue itself (src/lib/video-catalog-load.ts): read once.
  if (keptEnglish && process.env.NODE_ENV === "production") return keptEnglish
  const tags = englishTagsSchema.parse(readJson(englishFile("tags")))
  keptEnglish = loadVideoCatalog().flatMap((video) => inEnglish(video, tags) ?? [])
  return keptEnglish
}
