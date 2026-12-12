// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

"use client"

import { useEffect } from "react"
import { releasePath } from "@/lib/changelog-versions"

/**
 * Sends an old link to a version, `/nouveautes#2.3.0`, to the page that shows it. The anchor never
 * reaches the server, so the page that answered shows the latest version while the anchor names
 * another: when the browser has no element for the anchor and the anchor names a version, it goes to
 * that version's page, anchor kept. It looks when the page is shown and at every change of the
 * anchor (a link to `#2.3.0` followed from this very page changes only the anchor, which does not
 * load the page again). Renders nothing.
 */
export default function ReleaseHashRedirect({ versions, current }: { versions: readonly string[]; current: string }) {
  useEffect(() => {
    const follow = () => {
      let hash = window.location.hash.slice(1)
      try {
        hash = decodeURIComponent(hash)
      } catch {
        return
      }
      if (!hash || document.getElementById(hash)) return
      if (hash !== current && versions.includes(hash)) window.location.replace(`${releasePath(hash, versions)}#${encodeURIComponent(hash)}`)
    }
    follow()
    window.addEventListener("hashchange", follow)
    return () => window.removeEventListener("hashchange", follow)
  }, [versions, current])
  return null
}
