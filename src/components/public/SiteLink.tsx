// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import Link from "next/link"
import type { AnchorHTMLAttributes } from "react"
import { isFrench } from "@/i18n/current"
import { isEnglishSitePath } from "@/i18n/site-paths"

/** Sign-in and its pages follow the browser's language, not the address's. */
const ORGANISER_PAGE = /^\/admin(\/|$)/

/**
 * A link of the site's own pages (#1981). To a page that may be in another language, a whole page
 * load: `<html lang>` and the texts the browser keeps belong to the page that was loaded, and a
 * client navigation would leave them as they were. A `next/link` everywhere else.
 */
export default function SiteLink({ href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const path = href.split(/[?#]/)[0]
  const sameLanguage = !ORGANISER_PAGE.test(path) && isEnglishSitePath(path) === !isFrench()
  return sameLanguage || href.startsWith("#") ? <Link href={href} {...props} /> : <a href={href} {...props} />
}
