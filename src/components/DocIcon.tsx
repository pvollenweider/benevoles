// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The picture put just before a link to the documentation on the public pages and before the admin help links: an open book, drawn
 * in the stroke of the other pictograms, at the size of the text (1.1 em) and in the link's own
 * colour. Decorative (aria-hidden): the link's words are the only information. The links the
 * Markdown writes (the « En savoir plus » lines) get the same book from the `doc-more` class
 * (src/app/globals.css); keep the two drawings the same.
 */
export default function DocIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      className={`mr-[0.4em] inline-block h-[1.1em] w-[1.1em] shrink-0 align-[-0.2em] ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 6.5C10.5 5 8 4.5 4 4.5V18.5C8 18.5 10.5 19 12 20.5C13.5 19 16 18.5 20 18.5V4.5C16 4.5 13.5 5 12 6.5Z" />
      <path d="M12 6.5V20.5" />
    </svg>
  )
}
