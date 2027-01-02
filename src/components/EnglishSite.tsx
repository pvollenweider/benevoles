"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createContext, useContext, type ReactNode } from "react"

/**
 * What the browser cannot read about the public site in English (#1981), given by the root layout:
 * whether the operator opened it.
 */
type EnglishSite = { open: boolean }
const Site = createContext<EnglishSite>({ open: false })

export function EnglishSiteProvider({ value, children }: { value: EnglishSite; children: ReactNode }) {
  return <Site.Provider value={value}>{children}</Site.Provider>
}

export const useEnglishSite = (): EnglishSite => useContext(Site)
