// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The social cards (src/app/og-image.png/) are drawn at run time, so an instance's own `SITE_NAME`
 * reaches them (#1803: rendered once at build, every instance using the published image showed
 * the project's name). Each card is drawn once per process and kept: the paths are a fixed list
 * (the home card and one per documentation page, any other path is a 404), so the cache is bounded
 * and a burst of requests costs one drawing, not one each.
 */
const cards = new Map<string, Promise<ArrayBuffer>>()

/** One day in shared caches: a card changes only with a new release. */
export const SOCIAL_CARD_CACHE_CONTROL = "public, max-age=86400, s-maxage=86400"

export async function cachedSocialCard(key: string, draw: () => Response): Promise<Response> {
  let bytes = cards.get(key)
  if (!bytes) {
    bytes = draw().arrayBuffer()
    cards.set(key, bytes)
    // A failed drawing is not kept: the next request tries again.
    bytes.catch(() => cards.delete(key))
  }
  return new Response(await bytes, { headers: { "Content-Type": "image/png", "Cache-Control": SOCIAL_CARD_CACHE_CONTROL } })
}

/** For tests only. */
export function clearSocialCardCache() {
  cards.clear()
}
