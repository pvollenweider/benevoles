// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { sectionPicture } from "@/components/public/SectionPictures"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { publicPage } from "@/lib/doc-pages"
import { renderFeaturesPage, type RenderedFeaturesPage } from "@/lib/public-content"

/**
 * The drawing of each section of a page (SectionPictures.tsx), found by the anchor of its French
 * heading. An English page has the same sections in the same order (a test checks it), so its
 * sections take the drawing of the French one at their place.
 */
export function sectionArt(path: string, page: RenderedFeaturesPage): (sectionId: string) => React.ReactNode {
  const french = publicPage(path, DEFAULT_LOCALE)
  if (!french.source || publicPage(path).source === french.source) return (id) => sectionPicture(path, id)
  const ids = renderFeaturesPage(null, french.source, french.title).sections.map((s) => s.id)
  return (id) => sectionPicture(path, ids[page.sections.findIndex((s) => s.id === id)] ?? id)
}
