// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The words of the page where a person takes over a series (#1923, lot 5d-3b), apart from the
 * screen so they can be tested. « tu », as every volunteer-facing text. Pure, safe in the browser.
 */

import { clockTime } from "@/lib/gantt-utils"
import { absenceDay } from "@/lib/volunteer-absence-copy"
import type { EventKind } from "@/lib/event-kind"
import { HANDOVER_REFUSAL_ACTIVITY_TEXT, HANDOVER_REFUSAL_TEXT, type HandoverRefusal } from "@/lib/series-handover"
import { compareCodeUnits } from "@/lib/sort-order"

export type HandoverPageState = "loading" | "offer" | "waiting" | "applied" | "refused_by_you" | "gone" | "too_many" | "offline"

/** The heading of each state, also the start of the tab's title. */
export const HANDOVER_PAGE_TITLES: Record<Exclude<HandoverPageState, "offer">, string> = {
  loading: "Proposition de reprise",
  waiting: "Passation en attente de validation",
  applied: "C'est fait\u00a0: le créneau est à toi",
  refused_by_you: "Proposition refusée",
  gone: "Cette proposition est terminée",
  too_many: "Trop de tentatives",
  offline: "Page indisponible pour le moment",
}

export function offerTitle(holderName: string): string {
  return `${holderName} te propose de reprendre son créneau`
}

export const HANDOVER_PAGE_TEXT = {
  loading: "Chargement de la proposition…",
  waiting: "Tu as accepté la proposition. La passation doit encore être validée ; d'ici là, rien ne change. Tu recevras la réponse par email.",
  applied: "Toutes les dates du créneau sont à toi. Ton lien personnel, pour voir et gérer tes inscriptions, est dans l'email envoyé à ton adresse. Pas d'email\u00a0? Regarde dans les indésirables.",
  refusedByYou: "Personne n'est inscrit à ta place, et la personne qui t'a fait la proposition en est informée par email.",
  gone: "Elle a peut-être été retirée, refusée, déjà acceptée, ou le délai pour répondre est passé. Si tu attendais ce créneau, réponds à l'email que tu as reçu ou écris à la personne qui te l'a proposé.",
  tooMany: "Ce lien a été ouvert trop de fois en peu de temps. Attends quelques minutes, puis réessaie.",
  offline: "La page n'a pas pu être chargée\u00a0: vérifie ta connexion à internet, puis réessaie. Ton lien reste valable.",
  retry: "Réessayer",
  retrying: "Nouvelle tentative…",
  retryFailed: "Toujours impossible de charger la proposition. Réessaie dans quelques minutes.",
  approval: "Chaque passation doit être validée avant de se faire.",
  formHeading: "Avant de répondre",
  formIntro: "Ces informations sont demandées pour toute inscription à ce créneau.",
  preview: "Voir ce qui se passera",
  previewing: "Vérification en cours…",
  previewHeading: "Ce qui se passera",
  accept: "Accepter",
  accepting: "Acceptation en cours…",
  edit: "Modifier mes réponses",
  errorsHeading: "À corriger",
  newTerms: "Les dates ont changé\u00a0: relis-les avant d'accepter.",
  refuse: "Refuser la proposition",
  refuseCancel: "Annuler",
  refuseConfirm: "Oui, refuser",
  refusing: "Refus en cours…",
  requestFailed: "La demande n'a pas abouti\u00a0: vérifie ta connexion à internet, puis réessaie. Tes réponses sont gardées.",
  requestTooMany: "Trop de tentatives en peu de temps. Attends quelques minutes, puis réessaie. Tes réponses sont gardées.",
  home: "Aller à l'accueil",
} as const

/** « Refuser la proposition ? Thomas recevra un email pour le savoir. »: first name only, no gendered word. */
export function refuseQuestion(holderName: string): string {
  const first = holderName.trim().split(/\s+/)[0] || "La personne"
  return `Refuser la proposition\u00a0? ${first} recevra un email pour le savoir.`
}

/** « Bar, de 18:00 à 22:00 », the slot that passes. */
export function slotLine(o: { roleName: string; startTime: string; endTime: string }): string {
  return `${o.roleName}, de ${clockTime(o.startTime)} à ${clockTime(o.endTime)}`
}

export function deadlineSentence(expiresDay: string, today: string): string {
  return `Tu peux répondre jusqu'au ${absenceDay(expiresDay, today)}.`
}

/** The heading of the dates, with their count before the list. */
export function datesHeading(count: number): string {
  return count === 1 ? "La date qui passerait à toi" : `Les ${count} dates qui passeraient à toi`
}

export function dayLine(day: string, today: string): string {
  const d = absenceDay(day, today)
  return d.charAt(0).toUpperCase() + d.slice(1)
}

export function keptSentence(days: string[], holderName: string, today: string): string | null {
  if (days.length === 0) return null
  const list = days.map((d) => absenceDay(d, today)).join(", ")
  return days.length === 1
    ? `Le ${list} reste à ${holderName}\u00a0: trop proche pour être annulé.`
    : `Ces dates restent à ${holderName}, trop proches pour être annulées\u00a0: ${list}.`
}

export function droppedSentence(days: string[], today: string): string | null {
  if (days.length === 0) return null
  const list = days.map((d) => absenceDay(d, today)).join(", ")
  return days.length === 1
    ? `Le ${list} ne passe pas\u00a0: ce n'est pas une place confirmée (liste d'attente ou demande en cours).`
    : `Ces dates ne passent pas, ce ne sont pas des places confirmées (liste d'attente ou demande en cours)\u00a0: ${list}.`
}

/** What accepting would do, read before « Accepter ». */
export function previewSentences(p: { count: number; holderName: string; needsApproval: boolean }): string[] {
  const dates = p.count === 1 ? "La date passe" : `Les ${p.count} dates passent`
  const first = p.holderName.trim().split(/\s+/)[0] || p.holderName
  const out = [`${dates} à toi, et l'inscription de ${first} à toutes les dates s'arrête. Les dates suivantes du créneau s'ajouteront à ton inscription.`]
  out.push(p.needsApproval
    ? "La passation devra être validée avant de se faire ; d'ici là, rien ne change."
    : "La passation se fait dès que tu acceptes.")
  return out
}

export function refusalText(reason: HandoverRefusal, kind: EventKind = "benevolat"): string {
  return (kind === "activite" ? HANDOVER_REFUSAL_ACTIVITY_TEXT[reason] : undefined) ?? HANDOVER_REFUSAL_TEXT[reason] ?? HANDOVER_REFUSAL_TEXT.member_gone
}

/** The dates after a change: each marked when it is new or no longer passes (never color alone). */
export function datesWithChanges(before: string[], after: string[]): { day: string; mark: "new" | "removed" | null }[] {
  const was = new Set(before)
  const is = new Set(after)
  const all = [...new Set([...before, ...after])].sort(compareCodeUnits)
  return all.map((day) => ({ day, mark: !was.has(day) ? "new" : !is.has(day) ? "removed" : null }))
}

export const DATE_MARK_TEXT = { new: "nouvelle date", removed: "ne passe plus" } as const

/** The tab's title for a state. */
export function documentTitleFor(state: HandoverPageState, holderName?: string): string {
  if (state === "offer") return holderName ? `Proposition de ${holderName}` : HANDOVER_PAGE_TITLES.loading
  return HANDOVER_PAGE_TITLES[state]
}
