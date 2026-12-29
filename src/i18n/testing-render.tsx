// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactNode } from "react"
import { render as renderAlone, type RenderOptions } from "@testing-library/react"
import { textsIn } from "./testing"

/** Testing Library with the French catalogue around every component, as its page gives it. */
export * from "@testing-library/react"
export const render = (ui: ReactNode, options?: Omit<RenderOptions, "wrapper" | "queries">) => renderAlone(ui, { wrapper: textsIn("fr"), ...options })
