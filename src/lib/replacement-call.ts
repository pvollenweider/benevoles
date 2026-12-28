// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReplacementRefusal } from "@/lib/replacement-take-server"
import { TOO_MANY_ATTEMPTS, TOO_MANY_ATTEMPTS_TITLE, type TooManyAttemptsState } from "@/lib/too-many-attempts"

/** The page of a replacement call's link (#1927): its states and words. Pure, reached by the client. */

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
  // On the shift's waitlist, offered the place there, or a sign-up still to confirm.
  if (input.mine) return "pending"
  return input.free ? "open" : "full"
}

/** The heading of each view. */
export const REPLACEMENT_HEADINGS: Record<ReplacementView, string> = {
  open: "Une place s'est libérée",
  active: "Cette place est déjà à toi",
  requested: "Ta demande est déjà envoyée",
  pending: "Tu as déjà répondu pour ce créneau",
  full: "La place n'est plus libre",
  closed: "Ce créneau n'est plus disponible",
  gone: "Ce lien ne fonctionne plus",
  unavailable: "Espace indisponible",
  taken: "La place est à toi",
  requestSent: "Demande envoyée",
  refused: "Tu ne peux pas prendre cette place",
  stopped: "Tu ne recevras plus ces propositions",
}

/** The tab's title (WCAG 2.4.2). */
export const REPLACEMENT_TITLES: Record<ReplacementView | TooManyAttemptsState, string> = { ...REPLACEMENT_HEADINGS, open: "Une place à prendre", [TOO_MANY_ATTEMPTS]: TOO_MANY_ATTEMPTS_TITLE }

export const REPLACEMENT_TEXTS: Partial<Record<ReplacementView, string>> = {
  open: "Tu as coché «\u00a0Je peux dépanner\u00a0». Peux-tu aider sur ce créneau\u00a0?",
  active: "Tu n'as rien d'autre à faire.",
  requested: "La place est gardée pour toi. L'organisation te répondra par email.",
  pending: "Tu es en liste d'attente, ou ton inscription reste à confirmer. Regarde tes emails\u00a0: la suite s'y trouve.",
  full: "Cette fois, elle va à quelqu'un d'autre. Merci d'avoir proposé ton aide\u00a0!",
  closed: "Merci d'avoir proposé ton aide\u00a0!",
  gone: "Le créneau est peut-être passé. Pour voir tes inscriptions, ouvre le lien de ton email de confirmation.",
  taken: "Merci\u00a0! Tu vas recevoir un email de confirmation, avec un lien pour retrouver ton inscription.",
  requestSent: "Merci\u00a0! La place est gardée pour toi pendant que l'organisation regarde ta demande. Elle te répondra par email.",
  stopped: "C'est arrêté pour cet événement. Tes inscriptions ne changent pas. Si tu changes d'avis, recoche «\u00a0Je peux dépanner\u00a0» sur ta page «\u00a0Mes inscriptions\u00a0».",
}

/** Why the place can't be taken, for the refusals that depend on the person. */
export const REPLACEMENT_REFUSALS: Record<"absent" | "reserved" | "minimum_age" | "overlap" | "role_limit" | "workload" | "incomplete", string> = {
  absent: "Tu as indiqué une absence ce jour-là. Si tu peux venir, retire-la de ta page «\u00a0Mes inscriptions\u00a0» (le lien est dans ton email de confirmation), puis rouvre cette page.",
  reserved: "Ce poste est réservé à certaines personnes.",
  minimum_age: "Ce poste a un âge minimum. Si tu l'as déjà, écris à l'organisation : il lui manque peut-être ta date de naissance.",
  overlap: "Tu as déjà un autre créneau à ce moment-là.",
  role_limit: "Tu as déjà le nombre maximum de créneaux pour ce poste.",
  workload: "Avec ce créneau, tu aurais trop d'heures ou pas assez de pause.",
  incomplete: "Il manque une information pour ce poste, comme ton téléphone ou une réponse à une question. L'organisation peut la compléter avec toi.",
}

export const REPLACEMENT_CONVENTION_MISSING = "Coche la case pour accepter la convention."
export const REPLACEMENT_CONVENTION_CHANGED = "La convention vient de changer. Actualise la page pour lire la nouvelle version."
export const REPLACEMENT_REQUEST_FAILED = "Ta réponse n'est peut-être pas passée. Réessaie\u00a0: cela ne t'inscrira pas deux fois."
export const REPLACEMENT_TOO_MANY = "Trop d'essais. Attends une heure, puis réessaie."

/** What a refusal shows: a view, or a message next to the button when trying again can help. */
export function refusalOutcome(reason: ReplacementRefusal | "busy"): { view: "full" | "closed" | "gone" } | { view: "refused"; text: string } | { error: string } {
  switch (reason) {
    case "full":
    case "waitlist": return { view: "full" }
    case "closed": return { view: "closed" }
    case "not_in_pool": return { view: "gone" }
    case "convention": return { error: REPLACEMENT_CONVENTION_CHANGED }
    case "busy": return { error: "Plusieurs personnes répondent en même temps. Attends un instant, puis réessaie." }
    default: return { view: "refused", text: REPLACEMENT_REFUSALS[reason] }
  }
}
