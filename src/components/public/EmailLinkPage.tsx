// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import { useMessages } from "next-intl"
import PublicFooter from "@/components/PublicFooter"
import { orgPageFooterSite } from "@/lib/urls"

/** The frame of a short page opened from an email: one centred card, then the legal links. Server only. */
export default function EmailLinkPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="max-w-md w-full min-w-0 bg-white rounded-2xl border border-gray-200 p-6 sm:p-8">{children}</div>
      </main>
      <PublicFooter variant="legal" site={orgPageFooterSite()} texts={useMessages().footer} />
    </div>
  )
}
