// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Subtitles written by the application (#1981): the English ones of a video spoken in French. Each
 * segment of the narration is translated, and its time in the video is known; its text is cut into
 * cues spread over that time, in proportion to their length. Pure.
 */
export type CaptionSegment = { startMs: number; endMs: number; text: string }
export type Cue = CaptionSegment

export const LINE_MAX = 42
export const CUE_MAX_MS = 7_000

/** The text on one line, or two as even as possible; null when it takes more. */
function twoLines(words: readonly string[]): string | null {
  const text = words.join(" ")
  if (text.length <= LINE_MAX) return text
  let best: { text: string; gap: number } | null = null
  for (let cut = 1; cut < words.length; cut++) {
    const [first, second] = [words.slice(0, cut).join(" "), words.slice(cut).join(" ")]
    const gap = Math.abs(first.length - second.length)
    if (first.length <= LINE_MAX && second.length <= LINE_MAX && (!best || gap < best.gap)) best = { text: `${first}\n${second}`, gap }
  }
  return best?.text ?? null
}

/** What ending a cue on this word costs: nothing after a sentence, a little after a comma. */
const endCost = (word: string): number => (/[.!?…][”)]?$/.test(word) ? 0 : /[,;:][”)]?$/.test(word) ? 0.2 : 0.7)

/**
 * The cues of a segment: two lines of 42 characters and seven seconds at most, well filled, and cut
 * at the end of a sentence or after a comma where possible (the cheapest set of cuts).
 */
export function segmentCues({ startMs, endMs, text }: CaptionSegment): Cue[] {
  const words = text.trim().split(/\s+/)
  const length = (from: number, to: number) => words.slice(from, to).join(" ").length + 1
  const perCharacter = (endMs - startMs) / length(0, words.length)
  const best: { cost: number; from: number; lines: string }[] = [{ cost: 0, from: 0, lines: "" }]
  for (let to = 1; to <= words.length; to++) {
    best[to] = { cost: Infinity, from: to - 1, lines: words[to - 1] }
    for (let from = to - 1; from >= 0; from--) {
      const lines = twoLines(words.slice(from, to))
      const size = length(from, to)
      if (lines === null || (size * perCharacter > CUE_MAX_MS && from < to - 1)) break
      const cost = best[from].cost + (1 - size / (2 * LINE_MAX + 1)) ** 2 + endCost(words[to - 1]) + 0.1
      if (cost < best[to].cost) best[to] = { cost, from, lines }
    }
  }
  const cues: Cue[] = []
  for (let to = words.length; to > 0; to = best[to].from) {
    const at = (word: number) => startMs + Math.round(perCharacter * (word === 0 ? 0 : length(0, word)))
    cues.unshift({ startMs: at(best[to].from), endMs: at(to), text: best[to].lines })
  }
  return cues
}

const two = (n: number) => String(n).padStart(2, "0")
const vttTime = (ms: number) => `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, "0")}`
const vttText = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")

/** The WebVTT file of a whole video. */
export function webVtt(segments: readonly CaptionSegment[]): string {
  const cues = segments.flatMap(segmentCues).map((cue) => `${vttTime(cue.startMs)} --> ${vttTime(cue.endMs)}\n${vttText(cue.text)}\n`)
  return ["WEBVTT\n", ...cues].join("\n")
}
