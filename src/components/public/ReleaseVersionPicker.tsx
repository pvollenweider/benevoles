// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { releasePath } from "@/lib/changelog-versions"

/**
 * The list to choose a version of /nouveautes. A real <select> in a real GET form, so it works
 * without a script (the « Afficher » button then shows, and only then: `noscript:`), and with one
 * the page of the chosen version is shown as soon as the choice is made.
 *
 * A page that changes on selection is announced before the choice, in the text under the label
 * (WCAG 3.2.2), and does not trap the keyboard: on a closed list, the arrow keys change the value
 * and fire `change` at every press in some browsers, so a change made by an arrow key is not
 * followed; Enter, which confirms, is (also what commits a choice in an open list). A choice made
 * with the pointer, or with the picker of a phone, is followed at once.
 */
export default function ReleaseVersionPicker({ versions, current }: { versions: readonly { version: string; dateLabel: string }[]; current: string }) {
  const router = useRouter()
  const arrowed = useRef(false)
  // The list shows the version of the page: what is chosen until the page has changed, then the page's
  // own again (the next and previous links, the back button and a link to the latest version change
  // `current` while this list stays mounted, so the focus stays on it). The state is adjusted while
  // rendering, when the page's version differs from the one last seen (react.dev, « adjusting some
  // state when a prop changes »): no effect, no second paint with the old choice.
  const [chosen, setChosen] = useState(current)
  const [seen, setSeen] = useState(current)
  if (seen !== current) {
    setSeen(current)
    setChosen(current)
  }
  const ids = versions.map((v) => v.version)
  const go = (version: string) => {
    if (version !== current) router.push(releasePath(version, ids))
  }
  return (
    <form method="get" action="/nouveautes" className="not-prose mt-8 flex flex-wrap items-end gap-4 rounded-xl border border-blue-100 bg-blue-50 p-4 dark:border-gray-800 dark:bg-blue-950/40 forced-colors:border-[CanvasText]">
      <div className="min-w-0 flex-1 basis-72">
        <label htmlFor="release-version" className="block text-base font-semibold text-gray-900 dark:text-gray-100">
          Choisir une version
        </label>
        <p id="release-version-hint" className="mt-1 text-sm text-gray-700 dark:text-gray-300">
          La version choisie s&apos;affiche aussitôt. Au clavier, validez avec Entrée.
        </p>
        <div className="relative mt-2">
          <select
            id="release-version"
            name="version"
            value={chosen}
            aria-describedby="release-version-hint"
            className="min-h-11 w-full appearance-none rounded-lg border-2 border-gray-500 bg-white py-2 pl-4 pr-11 text-base text-gray-900 focus-visible:border-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-gray-400 dark:bg-gray-900 dark:text-gray-100 dark:focus-visible:border-blue-400 dark:focus-visible:outline-blue-400"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                arrowed.current = false
                const select = e.currentTarget
                // After the key has committed the choice of an open list.
                setTimeout(() => go(select.value), 0)
              } else if (!["Tab", "Shift", "Control", "Alt", "Meta"].includes(e.key)) {
                // Any other key (the arrows, Home and End, but also typing a letter, which picks the
                // option that starts with it) changes the value of a closed list without confirming.
                arrowed.current = true
              }
            }}
            onKeyUp={() => {
              arrowed.current = false
            }}
            onBlur={() => {
              arrowed.current = false
            }}
            onPointerDown={() => {
              arrowed.current = false
            }}
            onChange={(e) => {
              setChosen(e.currentTarget.value)
              if (!arrowed.current) go(e.currentTarget.value)
            }}
          >
            {versions.map((v) => (
              // A native list has one column: the number, a wide space (an em space), then the date in
              // parentheses, so the two read apart and a screen reader says it as a sentence.
              <option key={v.version} value={v.version}>
                {`Version ${v.version}\u2003(${v.dateLabel})`}
              </option>
            ))}
          </select>
          <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 fill-none stroke-gray-700 dark:stroke-gray-300 forced-colors:stroke-[CanvasText]" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 8l5 5 5-5" />
          </svg>
        </div>
      </div>
      {/* Only without a script, where nothing else submits the form. */}
      <button
        type="submit"
        className="hidden min-h-11 items-center rounded-full bg-blue-700 px-6 text-base font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 noscript:inline-flex dark:bg-blue-300 dark:text-gray-950 dark:hover:bg-blue-200"
      >
        Afficher
      </button>
    </form>
  )
}
