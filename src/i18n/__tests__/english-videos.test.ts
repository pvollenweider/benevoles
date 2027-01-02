// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { globSync, readFileSync } from "node:fs"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { GET } from "@/app/en/videos/[id]/captions.vtt/route"
import { applyVideoFilters, pageMediaUrls, tagsInUse, themesInUse } from "@/lib/video-catalog"
import { loadVideoCatalog } from "@/lib/video-catalog-load"
import { CUE_MAX_MS, LINE_MAX, segmentCues, webVtt } from "@/lib/video-captions"
import { englishVideo, loadSiteVideos } from "@/lib/video-languages"
import { metaLengthProblems } from "@/lib/meta-length"
import { isServerNotFound } from "@/lib/server-not-found"
import { videoDetailMetadata, videoJsonLd, videoLibraryMetadata, videoLibraryTitle, videoPageTitle, videoSitemapUrls, type VideoSeoContext } from "@/lib/video-seo"
import { inSiteLanguages } from "@/lib/video-seo-context"
import { withLanguageAlternates } from "@/lib/english-pages"
import { keepEnglishSite } from "../english-site"
import { inLanguage } from "../language-scope"
import { englishPathOf, frenchPathOf, otherLanguageHref, siteHref } from "../site-paths"
import { withSegmentTimes } from "../../../videos/lib/english-times"

vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://www.benevol.app", VIDEO_MEDIA_BASE_URL: "https://medias.benevol.app" } }))

const ctx: VideoSeoContext = { siteBase: "https://www.benevol.app", mediaBaseUrl: "https://medias.benevol.app" }
const english = <T,>(fn: () => T) => inLanguage("en", fn)
const french = loadVideoCatalog()
const published = french.filter((v) => v.published)
const translated = loadSiteVideos("en")
afterEach(() => keepEnglishSite(false))

describe("the videos in English (videos/en)", () => {
  it("are every published video, and nothing else", () => {
    expect(translated.filter((v) => v.published).map((v) => v.id)).toEqual(published.map((v) => v.id))
    const known = new Set(french.map((v) => v.slug))
    expect(globSync("videos/en/*.json").map((f) => path.basename(f, ".json")).filter((slug) => slug !== "tags" && !known.has(slug))).toEqual([])
  })

  it.each(published.map((v) => [v.slug, v] as const))("%s follows its French narration and its render", (slug, video) => {
    const en = englishVideo(slug)!
    // A new render has a new narration: read the English text again, then set its revision.
    expect(en.revision).toBe(video.revision)
    expect(en.segments.map((s) => s.id)).toEqual(video.manifest.segments.map((s) => s.id))
    expect([en.viewer.steps.length, en.viewer.remember.length]).toEqual([video.manifest.viewer.steps.length, video.manifest.viewer.remember.length])
    let end = 0
    for (const segment of en.segments) {
      expect(segment.startMs, segment.id).toBeGreaterThanOrEqual(end)
      expect(segment.endMs, segment.id).toBeGreaterThan(segment.startMs)
      end = segment.endMs
      // Readable while the French voice speaks.
      expect((segment.text.length / (segment.endMs - segment.startMs)) * 1000, segment.id).toBeLessThanOrEqual(20)
    }
    // The published file of EVENT_QUESTIONS stops 5.4 s before its last subtitle, in French too
    // (videos/FINAL_REVIEW_EVIDENCE.md): to remove with its next render.
    if (slug !== "event-questions") expect(end).toBeLessThanOrEqual(video.durationMs)
    const text = JSON.stringify([en.title, en.description, en.feature, en.viewer, en.segments.map((s) => s.text)])
    // A dash between two times is what the application shows.
    expect(text.replace(/(\d)–(?=\d)/g, "$1-")).not.toMatch(/[«»—–]|\\"|\b(?:créneau|bénévole|inscription|poste)s?\b/)
    expect(metaLengthProblems(english(() => videoPageTitle(translated.find((v) => v.slug === slug)!)), en.description)).toEqual([])
  })

  it("has every tag in English, and themes and filters that find videos", () => {
    const tags = JSON.parse(readFileSync("videos/en/tags.json", "utf8")) as Record<string, string>
    expect(Object.keys(tags).toSorted()).toEqual([...new Set(french.flatMap((v) => v.tags))].toSorted())
    expect(tagsInUse(translated)).toContain("waiting list")
    expect(english(() => themesInUse(translated)).map((t) => t.label)).toContain("Build a precise schedule")
    expect(applyVideoFilters(translated, { query: "waiting list" }).length).toBeGreaterThan(0)
  })
})

describe("English subtitles", () => {
  it("fit two lines of 42 characters and seven seconds, and keep every word", () => {
    for (const video of published) {
      for (const segment of englishVideo(video.slug)!.segments) {
        const cues = segmentCues(segment)
        expect(cues.map((c) => c.text).join(" ").replace(/\s+/g, " "), video.slug).toBe(segment.text.trim().replace(/\s+/g, " "))
        expect([cues[0].startMs, cues.at(-1)!.endMs]).toEqual([segment.startMs, segment.endMs])
        for (const [i, cue] of cues.entries()) {
          expect(cue.text.split("\n").length, cue.text).toBeLessThanOrEqual(2)
          for (const line of cue.text.split("\n")) expect(line.length, line).toBeLessThanOrEqual(LINE_MAX)
          expect(cue.endMs - cue.startMs, cue.text).toBeLessThanOrEqual(CUE_MAX_MS + 1)
          if (i > 0) expect(cue.startMs).toBe(cues[i - 1].endMs)
        }
      }
    }
  })

  it("end with a sentence where they can, and escape what a subtitle file reads as markup", () => {
    const text = "Open the event and go to the “Shifts” tab. Then click “Add a shift” and give it a name that everyone will understand."
    expect(segmentCues({ startMs: 0, endMs: 9000, text })[0].text.replace("\n", " ")).toBe("Open the event and go to the “Shifts” tab.")
    expect(webVtt([{ startMs: 3_661_005, endMs: 3_663_005, text: "Q&A <b>" }])).toBe("WEBVTT\n\n01:01:01.005 --> 01:01:03.005\nQ&amp;A &lt;b&gt;\n")
  })

  it("are served under /en, for a translated video only", async () => {
    const ask = (id: string) => GET(new Request("http://x"), { params: Promise.resolve({ id }) })
    const answer = await ask("EVENT_CREATE_BLANK")
    expect([answer.status, answer.headers.get("content-type")]).toEqual([200, "text/vtt; charset=utf-8"])
    expect(await answer.text()).toMatch(/^WEBVTT\n\n00:00:0/)
    expect([(await ask("NOPE")).status, (await ask("../catalog")).status]).toEqual([404, 404])
  })

  it("keep their text when a new render gives new times", () => {
    const file = { revision: 2, segments: [{ id: "a", startMs: 0, endMs: 10, text: "Hi" }, { id: "b", startMs: 10, endMs: 20, text: "Bye" }] }
    expect(withSegmentTimes(file, { a: { startMs: 5.4, endMs: 15.2 } })).toEqual({ revision: 2, segments: [{ id: "a", startMs: 5, endMs: 15, text: "Hi" }, { id: "b", startMs: 10, endMs: 20, text: "Bye" }] })
  })
})

describe("the pages of the videos in English", () => {
  const video = translated.find((v) => v.id === "EVENT_CREATE_BLANK")!

  it("have the same address under /en, in both directions", () => {
    expect([englishPathOf("/videos"), frenchPathOf("/en/videos")]).toEqual(["/en/videos", "/videos"])
    expect(siteHref("/videos/TEAM_NOTES#doc", "en")).toBe("/en/videos/TEAM_NOTES#doc")
    expect([otherLanguageHref("/videos/TEAM_NOTES"), otherLanguageHref("/en/videos/TEAM_NOTES")]).toEqual(["/en/videos/TEAM_NOTES", "/videos/TEAM_NOTES"])
    expect([englishPathOf("/videos/og-image.png"), frenchPathOf("/en/videos/nope"), frenchPathOf("/fr/videos")]).toEqual([null, null, null])
  })

  it("answer 404 for an unknown video", () => {
    const missing = (pathname: string) => isServerNotFound(pathname, { hasOrg: false, docSlugExists: () => true, videoExists: (p) => p === "TEAM_NOTES", blogPostExists: () => true, ressourceExists: () => true })
    expect(["/en/videos", "/en/videos/TEAM_NOTES", "/en/videos/NOPE", "/en/videos/og-image.png"].map(missing)).toEqual([false, false, true, false])
  })

  it("say their language, their subtitles and their addresses to search engines", () => {
    keepEnglishSite(true)
    const meta = english(() => withLanguageAlternates(videoDetailMetadata(video, ctx), ctx.siteBase, `/videos/${video.id}`))
    expect(meta.alternates).toMatchObject({ canonical: `https://www.benevol.app/en/videos/${video.id}`, languages: { fr: `https://www.benevol.app/videos/${video.id}`, en: `https://www.benevol.app/en/videos/${video.id}` } })
    expect(meta.openGraph).toMatchObject({ locale: "en_GB", title: video.title })
    const data = JSON.stringify(english(() => videoJsonLd(video, ctx)))
    expect(data).toContain(`"contentUrl":"https://www.benevol.app/en/videos/${video.id}/captions.vtt"`)
    expect(data).toContain("Video library")
    expect(data).not.toMatch(/Bibliothèque/)
    expect(english(() => videoLibraryMetadata(translated, ctx)).openGraph).toMatchObject({ images: [{ url: "https://www.benevol.app/en/videos/og-image.png" }] })
    expect(metaLengthProblems(english(videoLibraryTitle), english(() => videoLibraryMetadata(translated, ctx)).description as string)).toEqual([])
  })

  it("give the player the English subtitles, and a French page the published ones", () => {
    expect(english(() => pageMediaUrls(video, ctx.mediaBaseUrl))!.captions).toBe(`/en/videos/${video.id}/captions.vtt`)
    expect(pageMediaUrls(video, ctx.mediaBaseUrl)!.captions).toBe(`https://medias.benevol.app/${video.slug}/${video.slug}.vtt`)
    expect(english(() => pageMediaUrls(video, null))).toBeNull()
  })

  it("are in the sitemaps once the site is open only", () => {
    const pages = () => inSiteLanguages((videos) => videoSitemapUrls(videos, ctx)).filter((line) => line.startsWith("<loc>") && line.includes("/en/"))
    expect(pages()).toEqual([])
    keepEnglishSite(true)
    expect(pages()).toHaveLength(published.length + 1)
    // Whatever the language of who asks for the sitemap.
    expect(english(() => inSiteLanguages((videos) => videoSitemapUrls(videos, ctx)))[1]).toBe("<loc>https://www.benevol.app/videos</loc>")
  })
})
