// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { confirmationHtml } from "../confirmation-html"

const shift = { label: "Bar du soir", date: new Date("2030-07-06T00:00:00.000Z"), startTime: "18:30" }

describe("confirmationHtml (#1864)", () => {
  it("is null for an event without a message", () => {
    expect(confirmationHtml(null, "Léa", shift)).toBeNull()
    expect(confirmationHtml("   ", "Léa", shift)).toBeNull()
  })

  it("renders the Markdown with the volunteer's first name and first shift", () => {
    const html = confirmationHtml("Merci **{prénom}** ! Rendez-vous {date} à {heure} pour {créneau}.", "Léa", shift)!
    expect(html).toContain("<strong")
    expect(html).toContain("Léa")
    expect(html).toContain("samedi 6 juillet")
    expect(html).toContain("Bar du soir")
  })

  it("escapes a variable's value and strips the organiser's raw HTML", () => {
    const html = confirmationHtml("Bonjour {prénom} <script>alert(1)</script>", "<img src=x onerror=alert(1)>", shift)!
    expect(html).not.toContain("<script")
    expect(html).not.toContain("<img")
    expect(html).toContain("&lt;img")
  })

  it("fills no date when there is no shift", () => {
    expect(confirmationHtml("Date : {date}.", "Léa")).toContain("Date : .")
  })
})

describe("volunteer pages ship no Markdown renderer (#1864)", () => {
  it.each([
    "src/app/[eventSlug]/success/SuccessPageClient.tsx",
    "src/app/my/[token]/page.tsx",
  ])("%s does not import @/lib/markdown", (file) => {
    expect(readFileSync(join(process.cwd(), file), "utf8")).not.toMatch(/from "@\/lib\/markdown"/)
  })
})
