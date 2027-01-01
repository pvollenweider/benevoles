// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { fmt, crossesMidnight } from "@/lib/gantt-utils"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import type { useTranslations } from "next-intl"

/** The schedule's texts, messages/fr/public/event-schedule.json (#648). */
export type ScheduleTexts = ReturnType<typeof useTranslations<"eventSchedule">>

/** One shift as the public timeline (DayTimeline) draws it. */
export type TimelineShift = {
  id: string
  roleName: string
  label: string
  startTime: string
  endTime: string
  status: string
  capacity: number
  registered: number
  spotsLeft: number
  displayOrder?: number
  waitlistEnabled?: boolean
  /** « Sur validation » (#484): a sign-up is a request the organizer accepts or refuses. */
  requiresApproval?: boolean
  minAge?: number | null
  colorKey?: string | null
  /** Reserved to an answer (#962): said on the bar, never hidden nor disabled by it. */
  reservedAnswer?: { questionId: string; questionLabel: string; answers: string[] } | null
  /** Its sector (#1469), only when the event groups its shifts by sector on the sign-up page. */
  sectorId?: string | null
}

/** What the visitor already holds on a shift (#534): their registration's live status. */
export type HeldKind = (typeof LIVE_STATUSES)[number]

const HELD_KINDS: readonly string[] = LIVE_STATUSES

/** Shift id → held kind, from the session's registrations. Other statuses are not held. */
export function heldKinds(registrations: { shiftId: string; status: string }[]): Map<string, HeldKind> {
  const held = new Map<string, HeldKind>()
  for (const r of registrations) {
    if (HELD_KINDS.includes(r.status)) held.set(r.shiftId, r.status as HeldKind)
  }
  return held
}

export type BarTextInput = {
  shift: TimelineShift
  /** Held by the visitor: wins over selected, full, waitlist, conflict and reserved. */
  held?: HeldKind
  selected: boolean
  reserved: boolean
  locked: boolean
  /** Overlaps a shift already chosen or held: shown, not offered (its name must not offer it). */
  conflict?: boolean
  /** The role's limit per person, when it is reached (#466). */
  limitReached?: number
}

export type BarText = {
  /** The button's accessible name. */
  ariaLabel: string
  /** Held state in a word, or the role's limit reached, shown first under the bar (aria-hidden: the name says it). */
  tag: string | null
  /** A shorter tag for a narrow bar, when the tag has one (the role's limit, #1023). */
  tagShort: string | null
  /** The rest of the line under the bar (label, age, approval, waitlist), or null. */
  subLabel: string | null
}

/**
 * Name and visible texts of one bar of the public timeline. The name begins with what the bar
 * shows (WCAG 2.5.3, #808): its hours (« +1 » past midnight), its « inscrits/places » count, or its
 * state word (« Complet », « Fermé », « Réservé », « En attente »), then the role and what a press
 * does. A narrow bar shows only the start time, which the name contains too.
 */
export function barText({ shift, held, selected, reserved, locked, conflict = false, limitReached }: BarTextInput, t: ScheduleTexts): BarText {
  const hasLabel = shift.label !== shift.roleName
  const role = hasLabel ? `${shift.roleName} (${shift.label})` : shift.roleName
  const range = `${fmt(shift.startTime)}–${fmt(shift.endTime)}`
  const overnight = crossesMidnight(shift.startTime, shift.endTime)
  // The +1 mark is shown; the name also spells it out.
  const timeShown = overnight ? t("bar.nextDayShown", { range }) : range
  const timeSpoken = overnight ? t("bar.nextDay", { range }) : range

  if (held) {
    return { ariaLabel: t("bar.held", { time: timeShown, role, status: held }), tag: t(`held.${held}`), tagShort: null, subLabel: hasLabel ? shift.label : null }
  }

  const isFull = shift.status === "full"
  const isClosed = shift.status === "closed"
  // Over (src/lib/shift-ended.ts): like a closed shift, with its own word.
  const isEnded = shift.status === "ended"
  const isWaitlistable = isFull && (shift.waitlistEnabled ?? false)
  const unavail = (isFull && !isWaitlistable) || isClosed || isEnded
  // Informational only: we don't know a first-time visitor's age until the form, so this never
  // blocks selection here; real enforcement is server-side at submit (see #192). Said in the name
  // since the visual sub-label is aria-hidden.
  const needsApproval = shift.requiresApproval ?? false
  // #962: the shift stays selectable; the condition is a readable mention, checked at submit.
  const answer = answerNote(shift, t)
  const inName = (note: string | null) => (note ? ` (${note})` : "")
  const notes = inName(shift.minAge != null ? t("note.minAge", { age: shift.minAge }) : null) + inName(needsApproval ? t("note.approvalInName") : null) + inName(answer)
  // Said only where the bar can otherwise be taken: a bar that can't says its own reason.
  const limitShown = !selected && !reserved && !unavail && !conflict && !locked && limitReached !== undefined
  const limit = inName(limitShown ? t("note.limitInName", { max: limitReached }) : null)
  const places = () => inName(t("note.places", { free: shift.spotsLeft, capacity: shift.capacity }))
  // The « inscrits/places » count the bar shows while it can still be taken.
  const count = `${shift.registered}/${shift.capacity}`

  // Each name takes the word the bar shows (`word.*`) and the same hours and count, so a
  // translation cannot separate the name from the visible text (WCAG 2.5.3).
  const name = () => {
    if (reserved) return t("bar.reserved", { word: t("word.reserved"), role, time: timeSpoken })
    if (unavail && !selected) return t("bar.unavailable", { word: t(isEnded ? "word.ended" : isClosed ? "word.closed" : "word.full"), role, time: timeSpoken, notes })
    // A disabled bar must not offer an action: it says why it can't be chosen.
    // A full shift with a waitlist shows « Complet », like one without.
    if (conflict && !selected && isFull) return t("bar.conflictFull", { word: t("word.full"), role, time: timeSpoken, notes })
    if (conflict && !selected) return t("bar.conflict", { time: timeShown, count, role, notes })
    // Registrations closed (#1075): the reason in the name, in the list view's words; a bar's name is
    // what a screen reader says on focus, the schedule's description is not.
    if (locked && !selected) return t("bar.locked", { time: timeShown, count, role, notes, places: places() })
    if (isWaitlistable) {
      return selected
        ? t("bar.leaveQueue", { word: t("word.waiting"), count, role, time: timeSpoken, notes })
        : t("bar.joinQueue", { time: timeShown, count, role, notes, limit })
    }
    // No places once full or closed (a selected shift that filled up meanwhile).
    return t(selected ? "bar.deselect" : "bar.select", { time: timeShown, count, role, notes, places: unavail ? "" : places(), limit })
  }

  const details = [
    isWaitlistable && !selected ? t("note.fullQueue") : hasLabel ? shift.label : null,
    shift.minAge != null ? t("note.minAgeShort", { age: shift.minAge }) : null,
    needsApproval ? t("note.approval") : null,
    answer,
  ].filter(Boolean).join(" · ")

  return { ariaLabel: name(), tag: limitShown ? t("note.limit", { max: limitReached }) : null, tagShort: limitShown ? t("note.limitShort") : null, subLabel: details || null }
}

/** « Réponse requise : Permis de conduire, Oui », or null for a shift open to every answer. */
export function answerNote(shift: { reservedAnswer?: { questionLabel: string; answers: string[] } | null }, t: ScheduleTexts): string | null {
  const condition = shift.reservedAnswer
  return condition ? t("note.answer", { question: condition.questionLabel, answers: condition.answers.join(t("note.or")) }) : null
}

/** What the visitor can do with one shift (#808): the same answer for the timeline and the list. */
export type ShiftViewState = {
  /** Held by the visitor: wins over every other state. */
  held: HeldKind | undefined
  selected: boolean
  conflict: boolean
  reserved: boolean
  full: boolean
  closed: boolean
  /** Over: its end has passed (src/lib/shift-ended.ts). */
  ended: boolean
  waitlistable: boolean
  /** Full without a waitlist, closed or over. */
  unavailable: boolean
  /** The visual state of the bar (src/lib/roles.ts). */
  look: "selected" | "unavailable" | "default"
  /** Selecting or deselecting it does something. */
  clickable: boolean
}

export function shiftViewState({ shift, held, selected, conflict, reserved, locked }: {
  shift: Pick<TimelineShift, "status" | "waitlistEnabled">
  held?: HeldKind
  selected: boolean
  conflict: boolean
  reserved: boolean
  locked: boolean
}): ShiftViewState {
  const isHeld = !!held
  const isConflict = !isHeld && conflict
  const full = shift.status === "full"
  const closed = shift.status === "closed"
  const ended = shift.status === "ended"
  const waitlistable = full && (shift.waitlistEnabled ?? false)
  const unavailable = !isHeld && ((full && !waitlistable) || closed || ended)
  const isSelected = !isHeld && selected
  const isReserved = !isSelected && !isHeld && reserved
  const look = isSelected ? "selected" : (isConflict || unavailable || isReserved) ? "unavailable" : "default"
  const clickable = !isHeld && !isConflict && !unavailable && !isReserved && (!locked || isSelected)
  return { held, selected: isSelected, conflict: isConflict, reserved: isReserved, full, closed, ended, waitlistable, unavailable, look, clickable }
}

/** The lines of one item of the list view (#808): its visible text is its accessible name. */
export function shiftListText(shift: TimelineShift, view: ShiftViewState, opts: { locked: boolean; limitReached?: number }, t: ScheduleTexts): { title: string; status: string; details: string | null } {
  const role = shift.label !== shift.roleName ? `${shift.roleName} (${shift.label})` : shift.roleName
  const range = `${fmt(shift.startTime)}–${fmt(shift.endTime)}`
  const time = crossesMidnight(shift.startTime, shift.endTime) ? t("list.nextDay", { range }) : range
  const status = () => {
    if (view.held) return t(`held.${view.held}`)
    if (view.selected) return t(view.waitlistable ? "list.selectedQueue" : "list.selected")
    if (view.ended) return t("word.ended")
    if (view.conflict) return t("list.conflict")
    if (view.reserved) return t("list.reserved")
    if (view.closed) return t("word.closed")
    if (view.full) return t(view.waitlistable ? "note.fullQueue" : "word.full")
    const places = t("note.places", { free: shift.spotsLeft, capacity: shift.capacity })
    if (opts.locked) return t("list.locked", { places })
    if (opts.limitReached !== undefined) return t("list.limit", { limit: t("note.limit", { max: opts.limitReached }), places })
    return places
  }
  const details = [
    shift.minAge != null ? t("note.minAge", { age: shift.minAge }) : null,
    shift.requiresApproval ? t("note.approval") : null,
    answerNote(shift, t),
  ].filter(Boolean).join(" · ")
  return { title: `${time} · ${role}`, status: status(), details: details || null }
}
