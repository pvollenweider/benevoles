// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Page } from "@playwright/test"

/**
 * Shows the converted pages in the pseudo-language (src/i18n/pseudo.ts), where every catalogue text
 * is between brackets. The server must run with I18N_PSEUDO=true.
 */
export async function usePseudoLocale(page: Page, url: string): Promise<void> {
  await page.context().addCookies([{ name: "locale", value: "fr-x-pseudo", url }])
}

/**
 * The texts of the page that did not come from the catalogue: visible texts, the tab title, and the
 * attributes read aloud. `own` lists what people wrote and the dates; the parts marked
 * « data-untranslated » are known to be left (src/i18n/Untranslated.tsx).
 */
export async function textsOutsideCatalogue(page: Page, own: readonly string[]): Promise<string[]> {
  return page.evaluate((known) => {
    const marked = (s: string) => /^\[[\s\S]*\]$/.test(s.trim())
    const skipped = (e: Element) => e.closest("script,style,noscript,[data-untranslated],next-route-announcer") !== null
    const found: string[] = marked(document.title) ? [] : [document.title]
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent?.trim() ?? ""
      const parent = walker.currentNode.parentElement
      if (!parent || !/\p{L}/u.test(text) || known.includes(text) || skipped(parent)) continue
      const block = parent.closest("p,h1,h2,h3,dt,dd,li,a,button,label,legend,th,td") ?? parent
      if (!marked(block.textContent ?? "")) found.push(text)
    }
    for (const e of document.body.querySelectorAll("[aria-label],[title],[alt],[placeholder]")) {
      if (skipped(e)) continue
      for (const name of ["aria-label", "title", "alt", "placeholder"]) {
        const value = e.getAttribute(name)
        if (value && !marked(value) && !known.includes(value)) found.push(`${name}: ${value}`)
      }
    }
    return found
  }, own)
}
