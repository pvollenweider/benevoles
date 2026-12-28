// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import { DEFAULT_LOCALE, frenchLang } from "./locales"

/**
 * A part of a converted page whose texts are not in the catalogue yet: it says it is in French on a
 * page in another language, and the pseudo-language check leaves it out (e2e/helpers/pseudo-locale.ts).
 * Nothing is added to the page in French.
 */
export default function Untranslated({ locale, children }: { locale: string; children: ReactNode }) {
  if (locale === DEFAULT_LOCALE) return children
  return <div lang={frenchLang(locale)} data-untranslated="">{children}</div>
}
