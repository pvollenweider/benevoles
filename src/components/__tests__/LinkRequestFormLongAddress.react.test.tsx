/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, fireEvent, cleanup } from "@testing-library/react"
import LinkRequestForm from "../LinkRequestForm"

afterEach(cleanup)

// #1531: the address pattern took eight seconds on this text, on each key press. The length is
// read first, and the address is refused like any incomplete one.
describe("LinkRequestForm with a very long address", () => {
  it("refuses it at once, with the usual message", () => {
    render(<LinkRequestForm />)
    const field = screen.getByRole("textbox")
    const start = performance.now()
    fireEvent.change(field, { target: { value: `a@${"a.".repeat(50_000)}@` } })
    fireEvent.blur(field)
    expect(performance.now() - start).toBeLessThan(1000)
    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByText("Indique une adresse email complète.")).toBeInTheDocument()
  })

  it("still accepts an ordinary address", () => {
    render(<LinkRequestForm />)
    const field = screen.getByRole("textbox")
    fireEvent.change(field, { target: { value: "camille.dubois@example.org" } })
    fireEvent.blur(field)
    expect(field).not.toHaveAttribute("aria-invalid")
  })
})
