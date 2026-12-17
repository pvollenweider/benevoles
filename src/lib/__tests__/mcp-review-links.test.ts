// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { draftReviewUrl, proposalReviewUrl, reviewNext } from "@/lib/mcp-review-links"

/** The review links the MCP tools return (#1742, staging trial of 17 December 2026). */
describe("review links", () => {
  it("points at the event's message page, a proposal of an existing event, or a proposed new event", () => {
    expect(draftReviewUrl("https://www.benevol.app/", "ev-1")).toBe("https://www.benevol.app/admin/events/ev-1/message")
    expect(proposalReviewUrl("https://www.benevol.app", "ev-1", "p-1")).toBe("https://www.benevol.app/admin/events/ev-1/proposals/p-1")
    expect(proposalReviewUrl("https://www.benevol.app", null, "p-2")).toBe("https://www.benevol.app/admin/events/proposed/p-2")
  })

  it("encodes ids, so an id cannot leave its path segment", () => {
    expect(proposalReviewUrl("https://x.test", "a/b", "c?d")).toBe("https://x.test/admin/events/a%2Fb/proposals/c%3Fd")
  })

  it("names the event and gives the link in the sentence for the assistant", () => {
    const url = "https://www.benevol.app/admin/events/ev-1/proposals/p-1"
    const text = reviewNext("changes", "Tournoi de foot junior", url)
    expect(text).toContain("« Tournoi de foot junior »")
    expect(text).toContain(url)
    expect(reviewNext("new_event", "Marché de Noël", url)).toContain("nouvel événement « Marché de Noël »")
    expect(reviewNext("draft", "Kermesse", url)).toContain("Rien n'a été envoyé")
  })
})
