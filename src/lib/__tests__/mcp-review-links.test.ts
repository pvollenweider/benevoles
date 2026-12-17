// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { draftReviewUrl, proposalReviewUrl, proposedReply, reviewNext } from "@/lib/mcp-review-links"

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

// Staging trial of 17 December 2026: only list_proposals and get_proposal gave a summary.
describe("reply of a stored proposal", () => {
  const expiresAt = new Date("2027-01-16T13:00:00Z")

  it("gives the same summary as the read-back tools, the link and the next step, for changes", () => {
    const r = proposedReply("https://www.benevol.app", "ev-1", { proposalId: "p-1", revision: 2, expiresAt, preview: { shiftsCreated: 1, shiftsEdited: 2 } as never, eventTitle: "Tournoi de foot junior" })
    expect(r).toMatchObject({ applied: false, proposalId: "p-1", revision: 2, expiresAt: "2027-01-16T13:00:00.000Z", eventTitle: "Tournoi de foot junior", reviewUrl: "https://www.benevol.app/admin/events/ev-1/proposals/p-1" })
    expect(r.summary).toBe("1 créneau ajouté, 2 modifiés.")
    expect(r.next).toContain("Proposition enregistrée pour « Tournoi de foot junior »")
  })

  it("names the proposed event for a new one, with its own review page", () => {
    const r = proposedReply("https://www.benevol.app", null, { proposalId: "p-2", revision: 1, expiresAt, preview: { eventCreated: { title: "Vide-grenier" }, shiftsCreated: 3, questionsCreated: 1 } as never, eventTitle: "Vide-grenier" })
    expect(r.summary).toBe("Nouvel événement « Vide-grenier », 3 créneaux ajoutés, 1 question d'inscription ajoutée.")
    expect(r.reviewUrl).toBe("https://www.benevol.app/admin/events/proposed/p-2")
    expect(r.next).toContain("nouvel événement « Vide-grenier »")
  })
})

