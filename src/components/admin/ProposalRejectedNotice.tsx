"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useRef } from "react"

/**
 * Shown on the event overview after « Rejeter les changements » (#1742, lot 5a), which reloads the
 * page: the line takes the focus so the page does not start from the top in silence. Also on the
 * events list after a proposed new event is rejected (lot 5b), with its own message.
 */
export default function ProposalRejectedNotice({ message }: { message?: string }) {
  const t = useTranslations("eventActions")
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    ref.current?.focus()
    // A reload must not say it again.
    const url = new URL(window.location.href)
    url.searchParams.delete("proposition")
    window.history.replaceState(window.history.state, "", url)
  }, [])
  return (
    <p ref={ref} tabIndex={-1} role="status" className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
      {message ?? t("proposalRejected")}
    </p>
  )
}
