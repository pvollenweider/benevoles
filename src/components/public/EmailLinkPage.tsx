// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import PublicFooter from "@/components/PublicFooter"
import Untranslated from "@/i18n/Untranslated"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { orgPageFooterSite } from "@/lib/urls"

/** The frame of a short page opened from an email: one centred card, then the legal links. Server only. */
export default function EmailLinkPage({ children, locale = DEFAULT_LOCALE }: { children: ReactNode; /** The page's language, on a page already in the catalogue. */ locale?: string }) {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="max-w-md w-full min-w-0 bg-white rounded-2xl border border-gray-200 p-6 sm:p-8">{children}</div>
      </main>
      <Untranslated locale={locale}><PublicFooter variant="legal" site={orgPageFooterSite()} /></Untranslated>
    </div>
  )
}
