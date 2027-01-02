// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

type EnglishSegment = { id: string; startMs: number; endMs: number; text: string }
type Times = Readonly<Record<string, { startMs: number; endMs: number }>>

/**
 * `videos/en/<slug>.json` with the times of a new render (#1981). Its texts and its revision stay:
 * a test refuses the file until someone has read it against the new narration and set the revision.
 */
export function withSegmentTimes<T extends { segments: EnglishSegment[] }>(english: T, times: Times): T {
  return { ...english, segments: english.segments.map((segment) => ({ ...segment, startMs: Math.round(times[segment.id]?.startMs ?? segment.startMs), endMs: Math.round(times[segment.id]?.endMs ?? segment.endMs) })) }
}
