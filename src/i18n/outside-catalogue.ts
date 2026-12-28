// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The texts of the current page that did not come from the catalogue, in the pseudo-language: visible
 * texts, the tab title, and the attributes read aloud. `known` lists what people wrote and the dates;
 * the parts marked « data-untranslated » are known to be left (Untranslated.tsx). Tests only: run by
 * Playwright inside the page, so it uses nothing from outside itself.
 */
export function textsOutsideCatalogue(known: readonly string[]): string[] {
  const skipped = (e: Element) => e.closest("script,style,noscript,[data-untranslated],next-route-announcer") !== null
  const hasLetters = (s: string) => /\p{L}/u.test(known.reduce((rest, k) => rest.replaceAll(k, ""), s))
  /** What is outside brackets, from an open bracket or not: a message may run over several elements. */
  let depth = 0
  const outside = (s: string) => [...s].filter((c) => {
    if (c === "[") depth++
    else if (c === "]") depth--
    else return depth === 0
    return false
  }).join("")
  const found = new Set<string>()
  if (hasLetters(outside(document.title))) found.add(document.title)
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const parent = walker.currentNode.parentElement
    if (!parent || skipped(parent)) continue
    const text = walker.currentNode.textContent ?? ""
    if (hasLetters(outside(text))) found.add(text.trim())
  }
  if (depth !== 0) found.add("unbalanced brackets")
  for (const e of document.body.querySelectorAll("[aria-label],[title],[alt],[placeholder]")) {
    if (skipped(e)) continue
    for (const name of ["aria-label", "title", "alt", "placeholder"]) {
      const value = e.getAttribute(name)
      if (value && hasLetters(outside(value))) found.add(`${name}: ${value}`)
    }
  }
  return [...found]
}
