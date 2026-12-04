// SPDX-FileCopyrightText: 2026 Les contributeurs de benevol.app
// SPDX-License-Identifier: AGPL-3.0-only

// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, render, screen } from "@testing-library/react"
import DocMoreLink from "../DocMoreLink"

// #1638: the admin « En savoir plus » link carries the documentation book of the public pages.
describe("DocMoreLink", () => {
  afterEach(cleanup)

  it("keeps its name and puts a decorative book before the words", () => {
    render(<DocMoreLink href="/doc/x" about="les créneaux" />)
    const link = screen.getByRole("link", { name: "En savoir plus sur les créneaux (ouvre dans un nouvel onglet)" })
    const svg = link.querySelector("svg")
    expect(svg).toHaveAttribute("aria-hidden", "true")
    expect(link.firstElementChild).toBe(svg)
    expect(link).toHaveAttribute("target", "_blank")
  })
})
