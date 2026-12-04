// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import "@testing-library/jest-dom/vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
import StepBoxes, { NextStepBox } from "@/components/public/StepBoxes"

const steps = [
  { title: "Préparez", text: "Texte un", icon: <svg data-testid="icon-1" /> },
  { title: "Partagez", text: "Texte deux", icon: <svg data-testid="icon-2" /> },
  { title: "Suivez", text: "Texte trois", icon: <svg data-testid="icon-3" /> },
]

describe("StepBoxes", () => {
  afterEach(() => { cleanup() })

  it("lists the steps in order, each heading saying « Étape n », with its text and picture", () => {
    render(<StepBoxes steps={steps} />)
    const items = screen.getAllByRole("listitem")
    expect(items).toHaveLength(3)
    items.forEach((item, i) => {
      expect(within(item).getByRole("heading", { level: 3 }).textContent).toContain(`Étape ${i + 1} : `)
      expect(within(item).getByTestId(`icon-${i + 1}`)).toBeInTheDocument()
    })
    expect(within(items[1]).getByText("Texte deux")).toBeInTheDocument()
  })

  it("draws an arrow between boxes only, hidden from assistive technology", () => {
    const { container } = render(<StepBoxes steps={steps} />)
    const arrows = container.querySelectorAll('svg[aria-hidden="true"][focusable="false"]')
    expect(arrows).toHaveLength(2)
  })

  it("puts the « Ensuite » box after the last step, in the same list", () => {
    render(<StepBoxes steps={steps}><NextStepBox /></StepBoxes>)
    const items = screen.getAllByRole("listitem")
    expect(items).toHaveLength(4)
    expect(within(items[3]).getByRole("heading", { level: 3 }).textContent).toContain("Ensuite : ")
    expect(within(items[3]).getByText("Il manque du monde ? On ajuste les créneaux ou on relance.")).toBeInTheDocument()
  })
})
