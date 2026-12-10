// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readdirSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  RESERVED_EVENT_PAGE_SLUGS,
  isReservedEventPageSlug,
  reservedEventPageSlugError,
} from "@/lib/event-page-slug"

const eventSlugDir = path.join(process.cwd(), "src/app/[eventSlug]")

describe("event page reserved slugs", () => {
  it("reserves every static folder of src/app/[eventSlug]", () => {
    const staticFolders = readdirSync(eventSlugDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => !/^[[(@_]/.test(name))

    expect(staticFolders.length).toBeGreaterThan(0)
    for (const name of staticFolders) {
      expect(RESERVED_EVENT_PAGE_SLUGS.has(name), name).toBe(true)
    }
  })

  it("matches regardless of case and surrounding spaces", () => {
    expect(isReservedEventPageSlug(" Success ")).toBe(true)
    expect(isReservedEventPageSlug("planning")).toBe(false)
  })

  it("names the refused address in its message", () => {
    expect(reservedEventPageSlugError("success")).toContain("/success")
  })
})