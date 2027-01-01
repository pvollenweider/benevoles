"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { usePathname } from "next/navigation"
import { useEnglishSite } from "@/components/EnglishSite"
import { LANGUAGE_NAMES } from "@/i18n/language-choice"
import { DEFAULT_LOCALE, ENGLISH } from "@/i18n/locales"
import { isEnglishSitePath, otherLanguageHref } from "@/i18n/site-paths"

const linkClass =
  "inline-flex items-center min-h-6 rounded text-sm text-gray-600 dark:text-gray-300 underline underline-offset-2 decoration-gray-300 dark:decoration-gray-600 hover:decoration-current hover:text-gray-900 dark:hover:text-gray-100 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"

/**
 * « English » on a French page of the public site, « Français » on an English one (#1981), in the
 * language it leads to. A link, not a choice: each language has its own address, nothing is kept and
 * nobody is redirected. A whole page load: `<html lang>` changes with the address, and a screen
 * reader says the new page's title. Nothing on a French page while the English site is closed.
 */
export default function SiteLanguageLink({ className = "", tone = "" }: { className?: string; /** Colours for a page with its own, after the usual ones. */ tone?: string }) {
  const { open, units } = useEnglishSite()
  const pathname = usePathname() ?? "/"
  const english = isEnglishSitePath(pathname)
  if (!english && !open) return null
  const language = english ? DEFAULT_LOCALE : ENGLISH
  return (
    <p className={className}>
      <a href={otherLanguageHref(pathname, units)} hrefLang={language} lang={language} rel="external" className={tone || linkClass}>
        {LANGUAGE_NAMES[language]}
      </a>
    </p>
  )
}
