// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"
import { generateMetadata } from "../layout"

vi.mock("next-intl/server", async () => (await import("@/i18n/testing")).frenchServer)

// The activation page is a client component: its title comes from this server layout (#1142).
describe("accept-invite layout", () => {
  it("gives the activation page its own browser title", async () => {
    expect((await generateMetadata()).title).toBe("Activer votre compte")
  })
})
