// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import { frenchLang } from "./locales"

/** A text in French inside a sentence of the page: marked on a page in another language, bare in French. */
export default function French({ locale, children }: { locale: string; children: ReactNode }) {
  const lang = frenchLang(locale)
  return lang ? <span lang={lang}>{children}</span> : children
}
