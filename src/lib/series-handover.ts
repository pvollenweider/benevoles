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
import { compareCodeUnits } from "@/lib/sort-order"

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
export type HandoverEndReason = "withdrawn" | "refused" | "expired" | "approval_expired" | "series_stopped" | "member_gone" | "declined_by_organisation"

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
 * What the person agrees to: the series and each date that passes to them, with its place and its
 * hours. A change between the preview they read and their acceptance (a date gone past its
 * deadline, a shift cancelled, moved or given other hours) gives another hash, and the acceptance
 * asks them to read again.
 */
export function handoverTermsHash(seriesId: string, dates: AcceptedDate[]): string {
  const items = dates.map((d) => `${d.day}|${d.id}|${d.shiftId}|${d.startTime}|${d.endTime}`).sort(compareCodeUnits)
  return hashToken(`handover:${seriesId}:${items.join(",")}`)
}

/** How long an accepted handover waits for an organiser before it ends (Codex, 2026-12-22). */
export const HANDOVER_APPROVAL_DAYS = 14
export const HANDOVER_APPROVAL_MS = HANDOVER_APPROVAL_DAYS * 24 * 60 * 60 * 1000

/** One date the person agreed to take, as it was: its place and its hours. */
export type AcceptedDate = { id: string; shiftId: string; day: string; startTime: string; endTime: string }
/** What was agreed when the acceptance waits for an organiser. */
export type AcceptedTerms = { transfer: AcceptedDate[] }

export function acceptedDateOf(r: HandoverRegistration): AcceptedDate {
  return { id: r.id, shiftId: r.shift.id, day: dayOf(r.shift.date), startTime: r.shift.startTime, endTime: r.shift.endTime ?? "" }
}

/** Reads the stored snapshot; null when absent or not of this shape (the strict check then applies). */
export function readAcceptedTerms(raw: unknown): AcceptedTerms | null {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as AcceptedTerms).transfer)) return null
  const ok = (d: unknown): d is AcceptedDate => !!d && typeof d === "object"
    && ["id", "shiftId", "day", "startTime", "endTime"].every((k) => typeof (d as Record<string, unknown>)[k] === "string")
  const transfer = (raw as AcceptedTerms).transfer
  return transfer.every(ok) ? { transfer } : null
}

/**
 * Whether an organiser's decision still matches what the person agreed to (Codex, 2026-12-22,
 * option B). A weekly series moves while it waits, and only that is allowed: an agreed date that
 * went past its cancellation deadline (it stays with the holder) or whose day has come, and new
 * dates later than every agreed one (the series growing, which the acceptance page announces).
 * Anything else (a date cancelled, a slot moved or changed, a place confirmed inside the agreed
 * range) needs the person's agreement again.
 */
export function decisionKeepsTerms(
  accepted: AcceptedTerms,
  current: { transfer: AcceptedDate[]; keptIds: string[] },
  today: string,
): boolean {
  const now = new Map(current.transfer.map((d) => [d.id, d]))
  const kept = new Set(current.keptIds)
  for (const a of accepted.transfer) {
    const c = now.get(a.id)
    if (c) {
      if (c.shiftId !== a.shiftId || c.day !== a.day || c.startTime !== a.startTime || c.endTime !== a.endTime) return false
    } else if (!kept.has(a.id) && a.day > today) {
      return false
    }
  }
  const agreed = new Set(accepted.transfer.map((a) => a.id))
  const last = accepted.transfer.reduce((m, a) => (a.day > m ? a.day : m), "")
  return current.transfer.every((c) => agreed.has(c.id) || c.day > last)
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
  overlap: "Une des dates chevauche un créneau où tu es déjà inscrit·e.",
  role_limit: "Tu as déjà atteint le nombre de créneaux permis pour ce poste.",
  workload: "Avec ces dates, ton programme serait trop chargé ou manquerait de pauses.",
  minimum_age: "Ce poste a un âge minimum, que tu n'as pas encore d'après ta date de naissance.",
  reserved: "Ce poste est réservé à d'autres personnes.",
  closed: "Un des créneaux est fermé ou annulé.",
  assigned_only: "Ce poste est attribué directement, sans inscription en ligne.",
  already_on_shift: "Tu es déjà inscrit·e à une de ces dates.",
  already_series: "Tu es déjà inscrit·e à toutes les dates de ce créneau.",
  member_gone: "Cette proposition n'est plus possible.",
  absent: "Tu as déclaré une absence à l'une de ces dates. Raccourcis-la depuis ta page personnelle si tu peux finalement venir.",
}

/** The reasons an activity says with its own words (#2049). */
export const HANDOVER_REFUSAL_ACTIVITY_TEXT: Partial<Record<HandoverRefusal, string>> = {
  role_limit: "Tu as déjà atteint le nombre de créneaux permis pour cette activité.",
  minimum_age: "Cette activité a un âge minimum, que tu n'as pas encore d'après ta date de naissance.",
  reserved: "Cette activité est réservée à d'autres personnes.",
  assigned_only: "Cette activité est attribuée directement, sans inscription en ligne.",
}

/** Refusals of a proposal, for the holder (tu). Never about whether the address is a member's. */
export const HANDOVER_PROPOSE_ERRORS = {
  invalid_email: "Cette adresse email n'est pas valide.",
  own_address: "C'est ta propre adresse : indique celle de la personne qui reprend le créneau.",
  exists: "Une proposition est déjà en cours pour cette série. Retire-la d'abord pour en faire une autre.",
  nothing_ahead: "Il ne reste aucune date confirmée à passer dans cette série.",
  too_many: "Tu as déjà fait plusieurs propositions aujourd'hui. Réessaie demain.",
} as const
