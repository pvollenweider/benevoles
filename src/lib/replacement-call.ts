// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReplacementRefusal } from "@/lib/replacement-take-server"
import { TOO_MANY_ATTEMPTS, TOO_MANY_ATTEMPTS_TITLE, type TooManyAttemptsState } from "@/lib/too-many-attempts"

/** The page of a replacement call's link (#1927): its states and words. Pure, reached by the client. */

/** What the page shows when it opens. */
export type ReplacementPageState = "open" | "active" | "requested" | "full" | "closed" | "gone" | "unavailable"
/** Then, the outcome of what the person did. */
export type ReplacementView = ReplacementPageState | "taken" | "requestSent" | "refused" | "stopped"

export type ReplacementDetails = {
  eventTitle: string
  roleName: string
  /** The shift's own name, null when it only repeats the poste. */
  label: string | null
  /** « Samedi 4 juillet » */
  day: string
  /** « de 10h à 12h » */
  time: string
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
  return input.free ? "open" : "full"
}

/** The heading of each view. */
export const REPLACEMENT_HEADINGS: Record<ReplacementView, string> = {
  open: "Une place s'est libérée",
  active: "Cette place est déjà à toi",
  requested: "Ta demande est déjà envoyée",
  full: "La place n'est plus libre",
  closed: "Ce créneau n'est plus à prendre",
  gone: "Lien expiré ou invalide",
  unavailable: "Espace indisponible",
  taken: "La place est à toi",
  requestSent: "Demande envoyée",
  refused: "Tu ne peux pas prendre cette place",
  stopped: "Tu ne recevras plus ces messages",
}

/** The tab's title (WCAG 2.4.2). */
export const REPLACEMENT_TITLES: Record<ReplacementView | TooManyAttemptsState, string> = { ...REPLACEMENT_HEADINGS, open: "Une place à prendre", [TOO_MANY_ATTEMPTS]: TOO_MANY_ATTEMPTS_TITLE }

export const REPLACEMENT_TEXTS: Partial<Record<ReplacementView, string>> = {
  active: "Tu es sur ce créneau : il n'y a rien d'autre à faire.",
  requested: "L'organisation va te répondre par email. La place est gardée pour toi d'ici là.",
  full: "Quelqu'un l'a prise, ou une personne en liste d'attente passe avant. Merci d'avoir voulu aider\u00a0!",
  closed: "Il a commencé, ou l'organisation ne cherche plus personne. Merci d'avoir voulu aider\u00a0!",
  gone: "Ce lien ne marche plus. Le créneau est passé, tu ne veux plus de ces messages, ou ton adresse a changé.",
  taken: "Merci\u00a0! Tu vas recevoir un email de confirmation, avec le lien pour gérer ton inscription.",
  requestSent: "Merci\u00a0! La place est gardée pour toi pendant que l'organisation décide. Elle te répondra par email.",
  stopped: "Tes inscriptions ne changent pas. Tu peux recocher «\u00a0Je peux dépanner\u00a0» quand tu veux, sur ta page «\u00a0Mes inscriptions\u00a0».",
}

/** Why the place can't be taken, for the refusals that depend on the person. */
export const REPLACEMENT_REFUSALS: Record<"absent" | "reserved" | "minimum_age" | "overlap" | "role_limit" | "workload" | "incomplete", string> = {
  absent: "Tu as indiqué une absence ce jour-là. Si tu es là finalement, retire-la de ta page «\u00a0Mes inscriptions\u00a0», puis rouvre ce lien.",
  reserved: "Ce poste est réservé à certaines personnes.",
  minimum_age: "Ce poste demande un âge minimum. Tu ne l'as pas à cette date, ou l'organisation n'a pas ta date de naissance.",
  overlap: "Tu as déjà un autre créneau à ce moment-là.",
  role_limit: "Tu as déjà le nombre maximum de créneaux pour ce poste.",
  workload: "Avec ce créneau, tu dépasserais les limites de pauses ou d'heures de l'événement, ou les tiennes.",
  incomplete: "Ce poste demande une information que l'organisation n'a pas, comme ton téléphone ou une réponse à une question.",
}

export const REPLACEMENT_CONVENTION_MISSING = "Coche la case pour accepter la convention."
export const REPLACEMENT_CONVENTION_CHANGED = "La convention vient de changer. Recharge la page pour lire la nouvelle version."
export const REPLACEMENT_REQUEST_FAILED = "Ta réponse n'est peut-être pas passée. Vérifie ta connexion et réessaie."
export const REPLACEMENT_TOO_MANY = "Trop d'essais. Réessaie dans une heure."

/** What a refusal shows: a view, or a message next to the button when trying again can help. */
export function refusalOutcome(reason: ReplacementRefusal | "busy"): { view: "full" | "closed" | "gone" } | { view: "refused"; text: string } | { error: string } {
  switch (reason) {
    case "full":
    case "waitlist": return { view: "full" }
    case "closed": return { view: "closed" }
    case "not_in_pool": return { view: "gone" }
    case "convention": return { error: REPLACEMENT_CONVENTION_CHANGED }
    case "busy": return { error: "Plusieurs personnes répondent en même temps. Réessaie." }
    default: return { view: "refused", text: REPLACEMENT_REFUSALS[reason] }
  }
}
