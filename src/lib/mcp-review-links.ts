// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Where the organiser reviews what an assistant prepared (#1742): the address the tools return,
 * so the assistant hands over a link instead of a path through the menus (staging trial of
 * 17 December 2026). Always on the site's own host, where the organiser signs in.
 */

const root = (base: string) => base.replace(/\/+$/, "")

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
