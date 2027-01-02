"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useRouter } from "next/navigation"
import { useEffect } from "react"

/** When to ask, after the page is there. */
const TRIES_MS = [0, 1_000, 4_000]

/**
 * Shown by the admin layout when the account's language is not the one the page came in (#1981): it
 * was changed on another device, or a request already under way put the older session back. Asking
 * for the session writes it again from the account, then the page comes back in its language and this
 * component goes. The links the page loads ahead leave with the older session and can write it back
 * just after: still here later, it asks again, a few times only, so it can never go round in circles.
 */
export default function LanguageCatchUp() {
  const router = useRouter()
  useEffect(() => {
    let left = false
    const ask = () => {
      fetch("/api/auth/session", { cache: "no-store" })
        .then((res) => { if (res.ok && !left) router.refresh() })
        .catch(() => {
          // Offline: the page stays in its language, the next one tries again.
        })
    }
    const timers = TRIES_MS.map((ms) => setTimeout(ask, ms))
    return () => {
      left = true
      timers.forEach(clearTimeout)
    }
  }, [router])
  return null
}
