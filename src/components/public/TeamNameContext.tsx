"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createContext, useContext } from "react"
import { teamNameOf } from "@/lib/team-name"

/** The association's own name, for every card of a volunteer's page (src/lib/team-name.ts). */
const TeamNameContext = createContext<string | null | undefined>(null)

export const TeamNameProvider = TeamNameContext.Provider
export const useTeamName = (): string => teamNameOf(useContext(TeamNameContext))
