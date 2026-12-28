// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReplacementRefusal } from "@/lib/replacement-take-server"

/** The page of a replacement call's link (#1927): its states. Pure, reached by the client. */

/** What the page shows when it opens. */
export type ReplacementPageState = "open" | "active" | "requested" | "pending" | "full" | "closed" | "gone" | "unavailable"
/** Then, the outcome of what the person did. */
export type ReplacementView = ReplacementPageState | "taken" | "requestSent" | "refused" | "stopped"

export type ReplacementDetails = {
  eventTitle: string
  /** The poste, with the shift's own name when it says more. */
  poste: string
  /** « Samedi 4 juillet » */
  day: string
  /** The hours of « de 10h à 12h ». */
  hours: { start: string; end: string; nextDay: boolean }
  place: string | null
  requiresApproval: boolean
  /** The convention to accept, with the hash that says which text was shown; null when none is asked. */
  convention: { text: string; hash: string } | null
}

export function replacementPageState(input: {
  found: boolean
  orgOpen: boolean
  /** Event published, calls on, shift open and not started. */
  callable: boolean
  /** The person's own registration on this shift, if any. */
  mine: string | null
  /** Places left once the waitlist has been served. */
  free: boolean
}): ReplacementPageState {
  if (!input.found) return "gone"
  if (!input.orgOpen) return "unavailable"
  if (input.mine === "active" || input.mine === "requested") return input.mine
  if (!input.callable) return "closed"
  // On the shift's waitlist, offered the place there, or a sign-up still to confirm.
  if (input.mine) return "pending"
  return input.free ? "open" : "full"
}

/** Why the place can't be taken, for the refusals that depend on the person: `replacementCall.refusals`. */
export type PersonalRefusal = Exclude<ReplacementRefusal, "full" | "waitlist" | "closed" | "not_in_pool" | "convention">

/** What a refusal shows: a view, or a message next to the button when trying again can help. */
export function refusalOutcome(reason: ReplacementRefusal | "busy"): { view: "full" | "closed" | "gone" } | { view: "refused"; refusal: PersonalRefusal } | { error: "convention" | "busy" } {
  switch (reason) {
    case "full":
    case "waitlist": return { view: "full" }
    case "closed": return { view: "closed" }
    case "not_in_pool": return { view: "gone" }
    case "convention":
    case "busy": return { error: reason }
    default: return { view: "refused", refusal: reason }
  }
}
