"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createContext, useContext } from "react"
import type { RegistrantWord } from "@/lib/registrant-word"

/** The organisation's word for the people who sign up (#1919), for every card of a public page. */
const RegistrantWordContext = createContext<RegistrantWord>("benevole")

export const RegistrantWordProvider = RegistrantWordContext.Provider
export const useRegistrantWord = (): RegistrantWord => useContext(RegistrantWordContext)
