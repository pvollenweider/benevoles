// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
"use client"

import { useRouter } from "next/navigation"
import { createContext, useContext, useState, useTransition, type ReactNode } from "react"
import { pageLanguageIs } from "@/i18n/current"
import { LANGUAGE_NAMES, chooseLanguage } from "@/i18n/language-choice"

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
  return { current, others: offered.length > 1 ? offered.filter((l) => l !== current && l in LANGUAGE_NAMES) : [] }
}

/** Whether the page exists in several languages. */
export const useHasLanguages = (): boolean => useContext(Languages).offered.length > 1

const buttonClass =
  "inline-flex items-center min-h-6 rounded underline underline-offset-2 decoration-gray-300 dark:decoration-gray-600 hover:decoration-current hover:text-gray-900 dark:hover:text-gray-100 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-400"

/**
 * « English » on a page in French, « Français » on a page in English. The page is asked again in the
 * other language without being left: the chosen shifts and what is typed in the form stay. Focus
 * stays on the button, and the change is said in the new language.
 */
export default function LanguageSwitch(props: { /** « La page est maintenant en français. », in the page's language. */ changed: string; className?: string }) {
  const { current, others } = useOtherLanguages()
  return others.length === 0 ? null : <OtherLanguages {...props} current={current} others={others} />
}

function OtherLanguages({ changed, className = "", current, others }: { changed: string; className?: string; current: string; others: string[] }) {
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
          className={buttonClass}
        >
          {LANGUAGE_NAMES[language]}
        </button>
      ))}
      <p role="status" lang={current} className="sr-only">{asked === current && !pending ? changed : ""}</p>
    </div>
  )
}

/**
 * One line above a volunteers' page that is not in the browser's language: the choice, each
 * language in its own name. It goes once a language is chosen; the change is then said from here, in
 * the new language, as the line itself is gone. Before the link that skips to the content: whoever
 * cannot read the page cannot read that link either.
 */
export function LanguageOffer(props: { /** Nothing chosen yet, and the page is not in the browser's language (src/i18n/page-languages.ts). */ shown: boolean; /** « La page est maintenant en français. », in the page's language. */ changed: string }) {
  const { current, offered } = useContext(Languages)
  const names = offered.filter((l) => l in LANGUAGE_NAMES)
  return names.length < 2 ? null : <OfferedLanguages {...props} current={current} names={names} />
}

function OfferedLanguages({ shown, changed, current, names }: { shown: boolean; changed: string; current: string; names: string[] }) {
  const router = useRouter()
  const [asked, setAsked] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <>
      {shown && (
        <nav aria-labelledby="language-offer" className="border-b border-gray-200 bg-white px-4 py-2 text-sm text-gray-700 print:hidden">
          <p id="language-offer" className="sr-only"><span lang="fr">Langue</span> / <span lang="en">Language</span></p>
          <ul className="mx-auto flex max-w-xl flex-wrap items-center gap-x-4 gap-y-1">
            {names.map((language) => (
              <li key={language}>
                <button
                  type="button"
                  lang={language}
                  aria-disabled={pending || undefined}
                  onClick={() => {
                    if (pending) return
                    chooseLanguage(language)
                    setAsked(language)
                    // This line is about to go: the keyboard moves on to the page rather than to nowhere.
                    const next = document.querySelector("main") ?? document.body
                    if (!next.hasAttribute("tabindex")) next.setAttribute("tabindex", "-1")
                    next.focus({ preventScroll: true })
                    startTransition(() => router.refresh())
                  }}
                  className={buttonClass}
                >
                  {LANGUAGE_NAMES[language]}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <p role="status" lang={current} className="sr-only">{asked === current && !pending && !shown ? changed : ""}</p>
    </>
  )
}
