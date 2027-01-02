// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
"use client"

import { isLanguage, languageName } from "@/i18n/locales"
import { useRouter } from "next/navigation"
import { createContext, useContext, useState, useTransition, type ReactNode } from "react"
import { pageLanguageIs } from "@/i18n/current"
import { chooseLanguage } from "@/i18n/language-choice"

/**
 * The languages of the page being shown (#1981), given by the root layout: the browser cannot read
 * which ones the association offers. Nothing is shown while French is the only one.
 */
type PageLanguages = { current: string; offered: readonly string[] }
const Languages = createContext<PageLanguages>({ current: "fr", offered: [] })

export function LanguagesProvider({ value, children }: { value: PageLanguages; children: ReactNode }) {
  pageLanguageIs(value.current)
  return <Languages.Provider value={value}>{children}</Languages.Provider>
}

/** Every other language of the page, in its own name. */
function useOtherLanguages() {
  const { current, offered } = useContext(Languages)
  return { current, others: offered.length > 1 ? offered.filter((l) => l !== current && isLanguage(l)) : [] }
}

/** Whether the page exists in several languages. */
export const useHasLanguages = (): boolean => useContext(Languages).offered.length > 1

const buttonClass =
  "inline-flex items-center rounded underline underline-offset-2 decoration-gray-300 dark:decoration-gray-600 hover:decoration-current hover:text-gray-900 dark:hover:text-gray-100 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"

/**
 * « English » on a page in French, « Français » on a page in English. The page is asked again in the
 * other language without being left: the chosen shifts and what is typed in the form stay. Focus
 * stays on the button, and the change is said in the new language.
 */
export default function LanguageSwitch(props: { /** « La page est maintenant en français. », in the page's language. */ changed: string; /** 44 px high, for a thumb. */ tall?: boolean; className?: string }) {
  const { current, others } = useOtherLanguages()
  return others.length === 0 ? null : <OtherLanguages {...props} current={current} others={others} />
}

function OtherLanguages({ changed, tall = false, className = "", current, others }: { changed: string; tall?: boolean; className?: string; current: string; others: string[] }) {
  const router = useRouter()
  const [asked, setAsked] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${className}`}>
      {others.map((language, i) => (
        <button
          key={i}
          type="button"
          lang={language}
          aria-disabled={pending || undefined}
          onClick={() => {
            if (pending) return
            chooseLanguage(language)
            setAsked(language)
            startTransition(() => router.refresh())
          }}
          className={`${buttonClass} ${tall ? "min-h-11 px-1" : "min-h-6"}`}
        >
          {languageName(language)}
        </button>
      ))}
      <p role="status" lang={current} className="sr-only">{asked === current && !pending ? changed : ""}</p>
    </div>
  )
}

/**
 * The switch at the top of every volunteers' page, at the right, always at the same place. Before
 * the link that skips to the content: whoever cannot read the page cannot read that link either.
 */
export function LanguageBar({ changed }: { /** « La page est maintenant en français. », in the page's language. */ changed: string }) {
  const { others } = useOtherLanguages()
  if (others.length === 0) return null
  return (
    <nav aria-labelledby="language-bar" className="bg-white px-4 text-sm text-gray-700 print:hidden">
      <p id="language-bar" className="sr-only"><span lang="fr">Langue</span> / <span lang="en">Language</span></p>
      <LanguageSwitch changed={changed} tall className="justify-end" />
    </nav>
  )
}
