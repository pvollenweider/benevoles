// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

export type Pause = { start: number; end: number }

/**
 * One pause per expected boundary (ms), in time order, chosen together: the pauses closest to where
 * the text puts the boundaries, a longer pause counting as closer. Short lines need this: taken one
 * by one, an early boundary can use up the pause of the next. Null when there are too few pauses.
 */
export function matchPauses(pauses: readonly Pause[], expected: readonly number[]): Pause[] | null {
  const cost = (p: Pause, at: number) => Math.abs((p.start + p.end) / 2 - at) - (p.end - p.start)
  // best[i]: the cheapest choice of the boundaries seen so far whose last pause is i.
  let best: ({ total: number; path: number[] } | null)[] = pauses.map((p) => expected.length ? { total: cost(p, expected[0]), path: [] } : null)
  best = best.map((b, i) => b && { ...b, path: [i] })
  for (const at of expected.slice(1)) {
    let before: { total: number; path: number[] } | null = null
    best = pauses.map((p, i) => {
      const chosen = before && { total: before.total + cost(p, at), path: [...before.path, i] }
      const current = best[i]
      if (current && (!before || current.total < before.total)) before = current
      return chosen
    })
  }
  const last = best.reduce((a, b) => (b && (!a || b.total < a.total) ? b : a), null)
  return last && last.path.map((i) => pauses[i])
}
