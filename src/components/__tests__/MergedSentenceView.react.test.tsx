// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render } from "@/i18n/testing-render"
import MergedSentenceView from "../admin/members/MergedSentenceView"

const merged = { kind: "merged" as const, keptId: "keep", keptName: "Marie Dupont", deletionDay: "2026-11-14" }

// #1014: why an absorbed record is still there, on its row and on its own page.
describe("MergedSentenceView", () => {
  afterEach(cleanup)

  it("the row links to the kept record and gives the deletion day", () => {
    const { container } = render(<MergedSentenceView state={merged} where="row" />)
    expect(container.textContent).toBe("Fusionnée dans Marie Dupont · supprimée automatiquement à partir du 14 novembre 2026")
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/admin/members/keep")
    expect(container.querySelector("a")?.textContent).toBe("Marie Dupont")
    expect(container.querySelector("time")?.getAttribute("datetime")).toBe("2026-11-14")
    expect(container.querySelector("[aria-hidden]")?.textContent).toBe(" · ")
  })

  it("an unknown kept record is said without a name nor a link", () => {
    const { container } = render(<MergedSentenceView state={{ ...merged, keptId: null, keptName: null }} where="row" />)
    expect(container.textContent).toBe("Fusionnée dans une autre fiche · supprimée automatiquement à partir du 14 novembre 2026")
    expect(container.querySelector("a")).toBeNull()
  })

  it("the record's own page also says how long it is kept", () => {
    const { container } = render(<MergedSentenceView state={merged} where="page" />)
    expect(container.textContent).toBe("Cette fiche a été fusionnée dans Marie Dupont. Elle est gardée 30 jours après la fusion, puis supprimée automatiquement à partir du 14 novembre 2026.")
  })
})
