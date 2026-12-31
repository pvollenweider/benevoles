// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { globSync, readFileSync } from "node:fs"
import type { AppLocale } from "../locales"
import { textsOutsideCatalogue } from "../outside-catalogue"

export const PSEUDO = "fr-x-pseudo" as AppLocale
const modules = globSync("src/lib/*.{ts,tsx}").map((f) => readFileSync(f, "utf8")).join("\n")

/**
 * The texts of an organiser screen, in the pseudo-language, that are not in the catalogue. A text the
 * shared modules (src/lib) still prepare in French, word for word, is for a later lot (#1981).
 */
export const outside = (known: string[]) => textsOutsideCatalogue(known).filter((text) => !modules.includes(text.replace(/^(aria-label|title|placeholder): /, "")))
