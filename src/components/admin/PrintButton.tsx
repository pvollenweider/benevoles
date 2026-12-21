// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
"use client"

import { useEffect, useRef } from "react"
import { focusFirstAvailableNextFrame, isFocusDropped } from "@/lib/focus-return"

/** « Imprimer » for a printable page (#1939); focus comes back to it when the print dialog closes (#554). */
export default function PrintButton({ label = "Imprimer" }: { label?: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const onAfterPrint = () => {
      if (isFocusDropped(document.activeElement)) focusFirstAvailableNextFrame([ref.current])
    }
    window.addEventListener("afterprint", onAfterPrint)
    return () => window.removeEventListener("afterprint", onAfterPrint)
  }, [])
  return (
    <button
      ref={ref}
      type="button"
      onClick={() => window.print()}
      className="bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg px-4 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
    >
      {label}
    </button>
  )
}
