// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
"use client"

import type { ReactNode } from "react"
import DocIcon from "@/components/DocIcon"
import { useApexHref } from "@/components/OrgPageFooter"

/**
 * « En savoir plus ↗ » after a short hint: the page of the documentation that holds the details
 * (src/lib/help-links.ts docHref). A new tab, so a form being filled in stays as it is; said
 * visibly (↗) and to screen readers, with the topic in the text so the link's name is clear out of
 * context (WCAG 2.4.4). Its name starts with the visible text (2.5.3). 24 px tall at least (2.5.8).
 * Never inside the text a field's aria-describedby points to: the field would read the link too.
 * Client-safe (no doc-units loading), unlike HelpLink. On an organisation's host the link carries
 * the site's address (useApexHref): callers pass the plain /doc/... path.
 * The page passes the link's whole text, topic included (#648); the organisers' screens name only the
 * topic (admin/DocTopicLink.tsx).
 */
export default function DocMoreLink({ href, children, className = "" }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={useApexHref(href)}
      target="_blank"
      rel="noopener"
      className={`inline-block py-0.5 font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${className}`}
    >
      <DocIcon />
      {children}{" "}
      <span aria-hidden="true" className="font-normal">↗</span>
    </a>
  )
}
