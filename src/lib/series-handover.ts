// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Handover of a series (#1923, lot 5d): the rules, without the database. The holder names a person
 * by address; the person accepts from the link emailed to them; then, in one locked transaction
 * (src/lib/series-handover-server.ts), every confirmed date of the series still before its
 * cancellation deadline becomes theirs, or none does.
 *
 * Which dates go: a confirmed place (`active`) whose shift has not started and is still before the
 * event's self-cancellation deadline (#946) passes to the person. A confirmed place past that
 * deadline stays with the holder, as when they stop a series: the handover takes effect after it.
 * A waitlist entry, an offer or a request does not pass: it is withdrawn the ordinary way when the
 * handover is applied, and the new series asks for those dates again through normal production.
 */

import { selfCancelState, type CancelDeadlineSetting, type ShiftWhen } from "./cancel-deadline"
import { hashToken } from "./token-hash"
import { SERIES_HANDOVER_STATUSES } from "./statuses"

export type HandoverStatus = (typeof SERIES_HANDOVER_STATUSES)[number]

/** A proposal waiting for the person, or for an organiser after the person accepted. */
export const HANDOVER_LIVE_STATUSES = ["open", "approval"] as const satisfies readonly HandoverStatus[]

/** Proposals one holder may make in 24 hours, withdrawn ones included: each emails a typed address. */
export const HANDOVER_PROPOSALS_PER_DAY = 5

/** How long the person has to answer. */
export const HANDOVER_DAYS = 7
export const HANDOVER_MS = HANDOVER_DAYS * 24 * 60 * 60 * 1000

/** Why a handover cannot happen now, for the person: one code, the first rule broken. */
export type HandoverRefusal =
  | "nothing_ahead" | "full" | "overlap" | "role_limit" | "workload" | "minimum_age" | "reserved"
  | "closed" | "assigned_only" | "already_on_shift" | "already_series" | "member_gone" | "absent"

/** Why a proposal ended, besides a successful handover. */
export type HandoverEndReason = "withdrawn" | "refused" | "expired" | "series_stopped" | "member_gone" | "declined_by_organisation"

export type HandoverRegistration = { id: string; status: string; shift: ShiftWhen & { id: string } }

export type HandoverSplit<R extends HandoverRegistration> = {
  /** Confirmed places that pass to the person, soonest first. */
  transfer: R[]
  /** Confirmed places past their deadline: they stay with the holder. */
  kept: R[]
  /** Waitlist entries, offers and requests: withdrawn at the handover, never passed on. */
  dropped: R[]
}

/**
 * Splits the holder's live registrations of the series. Shifts already started are history: in
 * none of the three lists.
 */
export function splitHandoverDates<R extends HandoverRegistration>(regs: R[], setting: CancelDeadlineSetting | null | undefined, timeZone: string, now: Date): HandoverSplit<R> {
  const out: HandoverSplit<R> = { transfer: [], kept: [], dropped: [] }
  const sorted = [...regs].sort((a, b) => dayOf(a.shift.date).localeCompare(dayOf(b.shift.date)) || a.shift.startTime.localeCompare(b.shift.startTime))
  for (const r of sorted) {
    const state = selfCancelState({ status: r.status, shift: r.shift, setting, timeZone, now })
    if (!state.allowed && (state.reason === "started" || state.reason === "ended")) continue
    if (r.status !== "active") out.dropped.push(r)
    else if (state.allowed) out.transfer.push(r)
    else out.kept.push(r)
  }
  return out
}

const dayOf = (d: Date | string) => (typeof d === "string" ? d : d.toISOString()).slice(0, 10)

/**
 * What the person agrees to: the series and the days that pass to them. A change between the
 * preview they read and their acceptance (a date gone past its deadline, a shift cancelled) gives
 * another hash, and the acceptance asks them to read again.
 */
export function handoverTermsHash(seriesId: string, days: string[]): string {
  return hashToken(`handover:${seriesId}:${[...days].sort().join(",")}`)
}

/** When a new proposal expires. */
export function handoverExpiry(now: Date): Date {
  return new Date(now.getTime() + HANDOVER_MS)
}

/** Whether an organiser must approve: the event asks it for swaps (the same setting), or a date is « sur validation ». */
export function handoverNeedsApproval(input: { eventApproval: boolean; anyRequested: boolean }): boolean {
  return input.eventApproval || input.anyRequested
}

/** The reason, for the person reading the proposal (tu, as every volunteer-facing text). */
export const HANDOVER_REFUSAL_TEXT: Record<HandoverRefusal, string> = {
  nothing_ahead: "Il ne reste aucune date confirmée à reprendre dans cette série.",
  full: "Un des créneaux est complet : la place ne peut pas passer à toi.",
  overlap: "Une des dates chevauche un créneau où tu es déjà inscrit.",
  role_limit: "Tu as déjà atteint le nombre de créneaux permis pour ce poste.",
  workload: "Ces dates dépasseraient les règles de charge de l'événement pour toi.",
  minimum_age: "Ce poste demande un âge minimum que ta date de naissance connue n'atteint pas.",
  reserved: "Ce poste est réservé à d'autres personnes.",
  closed: "Un des créneaux est fermé ou annulé.",
  assigned_only: "Ce poste est attribué par l'organisation seulement.",
  already_on_shift: "Tu es déjà inscrit à une de ces dates.",
  already_series: "Tu es déjà inscrit à toutes les dates de ce créneau.",
  member_gone: "Cette proposition n'est plus possible.",
  absent: "Tu as déclaré une absence à l'une de ces dates. Raccourcis-la depuis ta page personnelle si tu peux finalement venir.",
}

/** Refusals of a proposal, for the holder (tu). Never about whether the address is a member's. */
export const HANDOVER_PROPOSE_ERRORS = {
  invalid_email: "Cette adresse email n'est pas valide.",
  own_address: "C'est ta propre adresse : indique celle de la personne qui reprend le créneau.",
  exists: "Une proposition est déjà en cours pour cette série. Retire-la d'abord pour en faire une autre.",
  nothing_ahead: "Il ne reste aucune date confirmée à passer dans cette série.",
  too_many: "Tu as déjà fait plusieurs propositions aujourd'hui. Réessaie demain.",
} as const
