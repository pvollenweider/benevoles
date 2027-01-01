// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Where the organiser reviews what an assistant prepared (#1742): the address the tools return,
 * so the assistant hands over a link instead of a path through the menus (staging trial of
 * 17 December 2026). Always on the site's own host, where the organiser signs in.
 */

import { frenchAnswers } from "@/i18n/answers"
import type { ProposalPreview } from "@/lib/mcp-change-proposals"
import { proposalSummary } from "@/lib/mcp-change-review"
import { trimEndChars } from "./trim-chars"

const root = (base: string) => trimEndChars(base, "/")

/** The event's « Message » page, where its drafts wait (« Brouillons préparés par un assistant »). */
export function draftReviewUrl(base: string, eventId: string): string {
  return `${root(base)}/admin/events/${encodeURIComponent(eventId)}/message`
}

/** The review page of a proposal: of an existing event, or of a new one (`eventId` null). */
export function proposalReviewUrl(base: string, eventId: string | null, proposalId: string): string {
  const id = encodeURIComponent(proposalId)
  return eventId === null ? `${root(base)}/admin/events/proposed/${id}` : `${root(base)}/admin/events/${encodeURIComponent(eventId)}/proposals/${id}`
}

/** The sentence the tool returns: what to tell the organiser, with the event's name and the link. */
export function reviewNext(what: "draft" | "changes" | "new_event", eventTitle: string, url: string): string {
  if (what === "draft") return `Brouillon enregistré pour « ${eventTitle} ». Rien n'a été envoyé. Donnez ce lien à l'organisateur : il y relit le brouillon et l'envoie lui-même. ${url}`
  if (what === "changes") return `Proposition enregistrée pour « ${eventTitle} ». Rien n'a changé dans l'événement. Donnez ce lien à l'organisateur : il y relit la proposition et l'applique ou la rejette lui-même. ${url}`
  return `Proposition enregistrée : nouvel événement « ${eventTitle} ». Aucun événement n'est encore créé. Donnez ce lien à l'organisateur : il y relit la proposition, puis crée l'événement en brouillon ou la rejette. ${url}`
}

/**
 * What propose_event_changes and propose_new_event answer once a proposal is stored, with the same
 * one-line summary as list_proposals and get_proposal (staging trial of 17 December 2026: only the
 * read-back tools had it, so the assistant described the proposal from its own request).
 */
export function proposedReply(base: string, eventId: string | null, r: { proposalId: string; revision: number; expiresAt: Date; preview: ProposalPreview; eventTitle: string }) {
  const reviewUrl = proposalReviewUrl(base, eventId, r.proposalId)
  return {
    applied: false as const,
    proposalId: r.proposalId,
    revision: r.revision,
    expiresAt: r.expiresAt.toISOString(),
    preview: r.preview,
    summary: proposalSummary(frenchAnswers("assistantReview"), r.preview),
    eventTitle: r.eventTitle,
    reviewUrl,
    next: reviewNext(eventId === null ? "new_event" : "changes", r.eventTitle, reviewUrl),
  }
}
