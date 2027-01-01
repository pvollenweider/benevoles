"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/**
 * Shown by the admin layout when the account's language is not the one the page came in (#1981): it
 * was changed on another device, or a request already under way put the older session back. Asking
 * for the session writes it again from the account, then the page comes back in its language. Once
 * per page load, so it can never go round in circles.
 */
export default function LanguageCatchUp() {
  const router = useRouter()
  useEffect(() => {
    let left = false
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => { if (res.ok && !left) router.refresh() })
      .catch(() => {
        // Offline: the page stays in its language, the next one tries again.
      })
    return () => { left = true }
  }, [router])
  return null
}
