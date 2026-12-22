// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The words of the organisers' « Passations de séries » panel (#1923, lot 5d-4), « vous ». Pure,
 * safe in the browser. Hours are written « de 18:00 à 22:00 » (a dash is read inconsistently).
 */

import { clockTime } from "./gantt-utils"
import { absenceDay } from "./volunteer-absence-copy"
import type { HandoverRefusal } from "./series-handover"
import type { OrganiserHandover } from "./series-handover-admin"

type H = Pick<OrganiserHandover, "holderName" | "recipientName" | "recipientEmail" | "roleName" | "startTime" | "endTime" | "transfer" | "keptDuringWait" | "lastDay">

const NB = "\u00a0"

/** The person, by name once known, with the address they were reached at. */
export function recipientLabel(h: Pick<H, "recipientName" | "recipientEmail">): string {
  return h.recipientName ? `${h.recipientName} (${h.recipientEmail})` : h.recipientEmail
}
const recipientShort = (h: Pick<H, "recipientName" | "recipientEmail">) => h.recipientName ?? h.recipientEmail

export function handoverLead(h: H): string {
  return `${h.holderName} passe sa série à ${recipientLabel(h)}`
}

/** « Bar, le mardi, de 18:00 à 22:00 », the weekday from the first date when there is one. */
export function handoverSlot(h: H): string {
  const hours = h.startTime && h.endTime ? `de ${clockTime(h.startTime)} à ${clockTime(h.endTime)}` : ""
  const weekday = h.transfer[0] ? absenceDay(h.transfer[0], h.transfer[0]).split(" ")[0] : ""
  return [h.roleName, weekday ? `le ${weekday}` : "", hours].filter(Boolean).join(", ")
}

const dates = (n: number) => (n <= 1 ? `${n} date` : `${n} dates`)

export function handoverDatesText(h: H, today: string): string {
  if (h.transfer.length === 0) return `Plus aucune date ne passerait à ${recipientShort(h)}\u00a0: la validation n'aboutira pas.`
  const first = absenceDay(h.transfer[0], today)
  const last = absenceDay(h.transfer[h.transfer.length - 1], today)
  return h.transfer.length === 1
    ? `1 date passerait à ${recipientShort(h)}, le ${first}.`
    : `${dates(h.transfer.length)} passeraient à ${recipientShort(h)}, du ${first} au ${last}, puis les dates suivantes du créneau.`
}

/** Said in words, never by colour alone: dates kept by the holder because the decision waited. */
export function handoverKeptText(h: H, today: string): string | null {
  if (h.keptDuringWait.length === 0) return null
  const list = h.keptDuringWait.map((d) => absenceDay(d, today)).join(", ")
  return h.keptDuringWait.length === 1
    ? `Attention${NB}: le ${list} reste à ${h.holderName}, son délai d'annulation est passé pendant l'attente.`
    : `Attention${NB}: ces dates restent à ${h.holderName}, leur délai d'annulation est passé pendant l'attente${NB}: ${list}.`
}

export function handoverDeadlineText(h: H, today: string): string {
  return `À décider au plus tard le ${absenceDay(h.lastDay, today)}, sinon la passation n'a pas lieu.`
}

export function handoverOpenText(h: H, today: string): string {
  return `${h.holderName} a proposé sa série à ${h.recipientEmail}. En attente de sa réponse jusqu'au ${absenceDay(h.lastDay, today)}.`
}

/** The buttons' names: the visible word first, then who and which slot, unique per item. */
export function handoverButtonSuffix(h: H): string {
  return `, ${h.holderName} à ${recipientShort(h)}, ${handoverSlot(h)}`
}

/** The dialog's lead: who, how many dates, and what happens. */
export function decisionLead(h: H, approve: boolean): string {
  const who = recipientShort(h)
  const n = dates(h.transfer.length)
  if (approve && h.transfer.length === 0) return `Plus aucune date ne passerait à ${who}\u00a0: la validation n'aboutira pas.`
  return approve
    ? `${h.holderName} passe ses ${n} à ${who}. Toutes les règles d'inscription sont vérifiées à nouveau, puis la passation se fait.`
    : `${h.holderName} garde ses ${n}, ${who} ne les reprend pas.`
}

/** Why the rules stopped a validation, for organisers. */
const REFUSAL_FOR_ORGANISERS: Record<HandoverRefusal, (who: string) => string> = {
  nothing_ahead: () => "il ne reste aucune date à passer",
  full: () => "un des créneaux est complet",
  overlap: (who) => `une des dates chevauche un autre créneau de ${who}`,
  role_limit: (who) => `${who} a atteint le nombre de créneaux permis pour ce poste`,
  workload: (who) => `ces dates dépasseraient les règles de charge de l'événement pour ${who}`,
  minimum_age: (who) => `${who} n'a pas l'âge minimum du poste`,
  reserved: (who) => `ce poste est réservé à d'autres personnes que ${who}`,
  closed: () => "les dates ou leurs horaires ont changé depuis l'accord\u00a0: la personne doit accepter à nouveau",
  assigned_only: () => "ce poste est attribué par l'organisation seulement",
  already_on_shift: (who) => `${who} est déjà sur une de ces dates`,
  already_series: (who) => `${who} vient déjà à toutes les dates de ce créneau`,
  member_gone: () => "un des deux membres n'existe plus",
  absent: (who) => `${who} a déclaré une absence à l'une de ces dates`,
}

/** `session`: signed out meanwhile (401, 403); `error`: the server failed (5xx). */
export type DecisionAnswer = { kind: string; reason?: string }

/** What a decision did, said after it: `ok` false goes to the alert, never as a success. */
export function decisionMessage(h: H, answer: DecisionAnswer | null): { ok: boolean; text: string } {
  const who = recipientShort(h)
  if (!answer) return { ok: false, text: "La connexion a échoué\u00a0: rien n'a été fait. Réessayez." }
  switch (answer.kind) {
    case "applied": return { ok: true, text: `Passation validée\u00a0: ${who} reprend la série de ${h.holderName}. Les deux personnes sont prévenues par email.` }
    case "declined": return { ok: true, text: `Passation refusée\u00a0: ${h.holderName} garde sa série. Les deux personnes sont prévenues par email.` }
    case "refused": {
      const why = REFUSAL_FOR_ORGANISERS[answer.reason as HandoverRefusal]?.(who) ?? "une règle d'inscription l'empêche"
      return { ok: false, text: `La passation n'a pas pu se faire\u00a0: ${why}. Les deux personnes sont prévenues par email.` }
    }
    case "session": return { ok: false, text: "Votre session a expiré\u00a0: reconnectez-vous, puis réessayez. Rien n'a été fait." }
    case "gone": case "not_found": return { ok: false, text: "Cette passation a déjà été traitée, ou elle a pris fin." }
    default: return { ok: false, text: "La passation n'a pas pu être traitée. Réessayez." }
  }
}

/** The state of an ended handover, in words, first on its line. */
export function endedState(status: string, endReason: string | null): string {
  if (status === "applied") return "Faite"
  if (status === "withdrawn") return "Retirée par le titulaire"
  if (status === "expired") return endReason === "approval_expired" ? "Expirée sans décision de l'organisation" : "Expirée sans réponse"
  if (status === "refused") return endReason === "declined_by_organisation" ? "Refusée par l'organisation" : "Refusée par la personne"
  if (status === "impossible") {
    const why = endReason ? REFUSAL_FOR_ORGANISERS[endReason as HandoverRefusal]?.("la personne") : null
    return why ? `Impossible\u00a0: ${why}` : "Impossible"
  }
  return "Terminée"
}
