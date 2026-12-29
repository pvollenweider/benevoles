// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"

/**
 * « Voir sur la carte » to OpenStreetMap, in a new tab: a visible arrow says so (hidden from
 * screen readers, which hear it in the suffix), and the hidden text names the place, so the
 * link makes sense out of context.
 */
export default function MapLink({ href, place, className = "" }: { href: string; place: string; className?: string }) {
  const t = useTranslations("shiftInfo")
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${className}`}>
      {t("map")}<span aria-hidden="true"> ↗</span><span className="sr-only">{t("mapNewTab", { place })}</span>
    </a>
  )
}
