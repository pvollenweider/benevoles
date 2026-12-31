// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { spokenShift, type TimeTexts } from "./spoken-time"

/** The words of a confirmation (messages/fr/registrations/shift-override.json). */
export type OverrideTexts = ReturnType<typeof useTranslations<"shiftOverride">>

/**
 * An organiser placing someone on a shift that is full or closed (AUTHZ-15, owner decision
 * 2026-11-01): possible, but knowingly. Every organiser path that adds a person to a shift (manual
 * add, accepting a request, « Rétablir ») asks first, and the server refuses without the
 * confirmation; a cancelled shift is refused outright until it is reopened. Swap approval is the
 * one exception: both shifts keep the same number of people, and a cancelled shift already ends it.
 *
 * Pure, shared by the routes (which judge under the shift lock) and the pages (which word the
 * confirmation). Like the availability acknowledgement (#1146), a confirmation is a key bound to
 * what was shown: the action, the person or registration, the shift, its status, its places and
 * how many hold one. Another sign-up or a status change meanwhile asks again.
 */

/** What a confirmation unlocks. */
export type OverrideVia = "manual_add" | "accept" | "restore"

/** The shift as read under its lock: `occupied` counts the spots held by others (OCCUPYING_STATUSES). */
export type ShiftCapacityState = {
  id: string
  status: string
  capacity: number
  occupied: number
}

/** A shift that needs the organiser's confirmation, with what the page needs to word it. */
export type ShiftOverrideNeed = {
  shiftId: string
  key: string
  /** Inscriptions « Fermées ». */
  closed: boolean
  /** Every place taken, or the shift marked « Complet » by hand. */
  full: boolean
  /** Marked « Complet » by hand while places remain. */
  markedFull: boolean
  occupied: number
  capacity: number
}

export type ShiftGuard =
  | { kind: "ok" }
  | { kind: "cancelled" }
  | { kind: "confirm"; need: ShiftOverrideNeed }

export function shiftOverrideKey(via: OverrideVia, subjectId: string, s: ShiftCapacityState): string {
  return ["o1", via, subjectId, s.id, s.status, s.occupied, s.capacity].join("|")
}

/**
 * Whether placing one more person on the shift is plain, needs a confirmation, or is refused.
 * `subjectId`: the person for a manual add, the registration for an acceptance or a restore.
 */
export function guardShiftPlacement(via: OverrideVia, subjectId: string, s: ShiftCapacityState): ShiftGuard {
  if (s.status === "cancelled") return { kind: "cancelled" }
  const closed = s.status === "closed"
  const exhausted = s.occupied >= s.capacity
  const markedFull = s.status === "full" && !exhausted
  const full = exhausted || markedFull
  if (!closed && !full) return { kind: "ok" }
  return { kind: "confirm", need: { shiftId: s.id, key: shiftOverrideKey(via, subjectId, s), closed, full, markedFull, occupied: s.occupied, capacity: s.capacity } }
}




/** The 409 body a route answers when a confirmation is missing or stale. */
export type ShiftOverrideBody = {
  error: string
  code: "shift_override"
  shifts: (ShiftOverrideNeed & { roleName: string; label: string; date: string; startTime: string; endTime: string })[]
}

/** What the state is called in the catalogue. */
const stateKey = (n: Pick<ShiftOverrideNeed, "closed" | "full" | "markedFull">) =>
  !n.full ? "closed" : n.markedFull ? (n.closed ? "markedClosed" : "marked") : n.closed ? "fullClosed" : "full"

export type ShiftWords = { roleName: string; label: string; date: string; startTime: string; endTime: string }



/** Reads a 409 answer: the shifts to confirm, or null when it is another refusal. */
export function shiftOverrideOf(data: unknown): ShiftOverrideBody["shifts"] | null {
  const d = data as { code?: unknown; shifts?: unknown } | null
  return d && d.code === "shift_override" && Array.isArray(d.shifts) && d.shifts.length > 0 ? (d.shifts as ShiftOverrideBody["shifts"]) : null
}



/** « 5 places sur 5 sont prises », « 1 place sur 2 est prise », « aucune place sur 3 n'est prise ». */
export function takenText(t: OverrideTexts, n: Pick<ShiftOverrideNeed, "occupied" | "capacity">): string {
  return t("taken", { count: n.occupied, capacity: String(n.capacity) })
}

/** « Il y aura 6 personnes pour 5 places. » */
export function afterText(t: OverrideTexts, n: Pick<ShiftOverrideNeed, "occupied" | "capacity">): string {
  return t("after", { count: n.occupied + 1, capacity: n.capacity })
}

/** « Ce créneau est complet : 5 places sur 5 sont prises. », « Les inscriptions à ce créneau sont fermées. » */
export function overrideStateSentence(t: OverrideTexts, n: Pick<ShiftOverrideNeed, "closed" | "full" | "markedFull" | "occupied" | "capacity">): string {
  return t(`reason.${stateKey(n)}`, { taken: takenText(t, n) })
}

type Words = ShiftOverrideNeed & ShiftWords

/**
 * The confirmation, for one shift: the title names the state (« Créneau complet »), the lead says
 * it and asks once (« Ce créneau est complet : 5 places sur 5 sont prises. Ajouter Emma quand
 * même ? »), then « Il y aura 6 personnes pour 5 places. ». Several shifts (a manual add of
 * several): one line each. `register` for « Inscrire maintenant » (availability assistant).
 */
export function shiftOverrideWords(t: OverrideTexts, tTime: TimeTexts, action: OverrideVia | "register", name: string, needs: Words[]): { title: string; lead: string; lines: string[]; confirmLabel: string } {
  const what = !needs.some((n) => n.closed) ? "full" : needs.some((n) => n.full) ? "both" : "closed"
  const ask = t(`ask.${action}`, { name })
  const confirmLabel = t(`confirm.${action}`)
  if (needs.length === 1) {
    const n = needs[0]
    return { title: t(`title.one.${what}`), lead: `${overrideStateSentence(t, n)} ${ask}`, lines: [`${spokenShift(tTime, n)}.`, afterText(t, n)], confirmLabel }
  }
  const count = String(needs.length)
  return {
    title: t(`title.many.${what}`, { count }),
    lead: `${t(`chosen.${what}`, { count })} ${ask}`,
    lines: needs.map((n) => t(`line.${stateKey(n)}`, { shift: spokenShift(tTime, n), taken: takenText(t, n), after: afterText(t, n) })),
    confirmLabel,
  }
}

/** For a dialog already open (accept, restore): the warning box's text. */
export function shiftOverrideWarning(t: OverrideTexts, needs: Words[]): string {
  const n = needs[0]
  return `${overrideStateSentence(t, n)} ${afterText(t, n)}`
}
