// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { ENGLISH } from "@/i18n/locales"
import { buildDocIndexJson } from "@/lib/doc-index-json"

/** The search index of the guides listed in English (#1981), as the French one beside it. */
export const dynamic = "force-static"

const CACHE_CONTROL = "public, max-age=3600, stale-while-revalidate=86400"

export function GET() {
  return new Response(buildDocIndexJson(ENGLISH), {
    headers: { "Content-Type": "application/json", "Cache-Control": CACHE_CONTROL },
  })
}
