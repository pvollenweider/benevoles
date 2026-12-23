// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import fs from "fs"
import path from "path"
import { parseCatalogue } from "@/lib/feature-catalogue"
import { buildCatalogueView, type CatalogueView } from "@/lib/feature-catalogue-view"
import { DOC_SLUG_RE } from "@/lib/doc-href"
import { REPOSITORY_URL } from "@/lib/structured-data"

/** The Markdown table /fonctionnalites/toutes is rendered from (the only copy of that list). */
export const CATALOGUE_SOURCE = "content/pages/CATALOGUE.md"

const read = (file: string) => fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), file), "utf-8")

/** The catalogue as the page shows it, with the words of the guide sections its search also reads. */
export function loadCatalogueView(now: Date = new Date()): CatalogueView {
  return buildCatalogueView(parseCatalogue(read(CATALOGUE_SOURCE)), REPOSITORY_URL, (slug) => {
    if (!DOC_SLUG_RE.test(slug)) return null
    try {
      return read(`content/guide/${slug}.md`)
    } catch {
      return null
    }
  }, now.toISOString().slice(0, 10))
}
