// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dayInSentence } from "@/i18n/format"
import { draftTexts, draftsTexts } from "./draft-answer"
import type { EventKind } from "./event-kind"
import { absenceOn, judgeAvailabilityAcks, shiftInterval, type AbsenceForAck, type AckGiven, type AnswerForFit } from "./availability-assist"
import { nextDate } from "./event-availability"
import type { Interval } from "./interval-union"
import { localParts } from "./workload-policy"
import { shiftEndsAt } from "./cancel-deadline"
import { roleLimitBreaches } from "./role-limit"
import { memberMayTake } from "./role-reservation"
import { answerValuesMatch, type ReservedAnswerCondition } from "./role-answer"
import { shiftsClash } from "./shift-overlap"
import { materialTerms, type SwapShift } from "./shift-swaps"
import { BOOKED_STATUSES, COMMITTED_STATUSES } from "./registration-capacity"
import { spokenShift } from "./spoken-time"
import { shiftsTooYoungFor } from "./utils"
import { isoDay as day } from "./iso-day"
import { compareCodeUnits } from "./sort-order"
import { timesTexts } from "./spoken-time-answer"

/**
 * Draft assignments and their publication (#1146, lot C; Codex design of 2026-10-30): the rules,
 * pure and Prisma-free. The server (src/lib/draft-assignments-server.ts) reads the rows under its
 * locks and asks these functions.
 *
 * - A draft (DraftAssignment) is an organiser's « this person on this shift », prepared apart from
 *   the registrations: it holds no place, sends nothing, and nothing public, no count, export,
 *   reminder or statistic reads it. A generated proposal (#1172) writes ordinary draft rows with
 *   `source: "proposal"`; nothing is ever published without an organiser.
 * - Review snapshot: what the organiser last looked at, the shift's material terms
 *   (`draftShiftTerms`) and the person's answer for the dates that can reach the shift
 *   (`availabilityStamp`, independent review: a change of another date leaves the draft alone). When
 *   either changes, the draft is « à revoir » and publication refuses it, even when the new answer
 *   fits (Codex): the organiser looks again, never a silent refresh. The acknowledgement stays bound
 *   to the answer's revision (owner decision 6, Codex): after any change, a draft outside the
 *   answer needs a new confirmation.
 * - Publication (`judgeDraftBatch`): the selected drafts, all or nothing. Hard refusals: the event
 *   archived, a shift cancelled or over, a review out of date, a person no longer an active member,
 *   already on the shift, overlapping hours (#986), the shift's capacity counting the batch, a poste
 *   reserved to tags the person lacks (#470), a minimum age not reached or unknown (#192), the limit
 *   per person of a poste (#466, no « add anyway » in a batch: Codex). An organiser may assign a
 *   poste « attribué par l'organisation uniquement » (#1145). Outside declared availability needs
 *   the draft's acknowledgement, bound to the current answer (owner decision 6). The workload
 *   protection (#1171) is judged by the server on each person's whole batch at once, never row by row.
 */

/** The workload evaluator's verdict codes come from the server; these are the batch's own. */
export type DraftProblemCode =
  | "event_archived"
  | "not_in_use"
  | "drafts_changed"
  | "shift_cancelled"
  | "shift_ended"
  | "shift_changed"
  | "availability_changed"
  | "person_gone"
  | "already_on_shift"
  | "overlap"
  | "capacity"
  | "reserved"
  | "min_age"
  | "birthdate_missing"
  | "role_limit"
  | "ack_missing"
  | "absent"
  | "workload"

export type DraftProblem = {
  code: DraftProblemCode
  /** The full sentence, with the person's name: the server's refusal and the draft's dialog. */
  message: string
  /** The same without the person (the summary puts their name in its link), when one is named. */
  short?: string
  draftId?: string
  volunteerId?: string
  shiftId?: string
  details?: string[]
}

/** The cell's short marker of a problem: « Bloque la publication : places ». The sentence is in the summary. */
export const blockingMarker = (code: DraftProblemCode, kind: EventKind) => draftTexts(kind)("blocks", { problem: draftTexts(kind)(`markers.${code}`) })

/** At most this many drafts in one publication: a festival's planning, not a bulk import. */
export const MAX_PUBLISH_DRAFTS = 500

/** At most this many pending drafts on one event. */
export const MAX_EVENT_DRAFTS = 3000

/** Versioned, so a later change of what counts as « the shift changed » reads older drafts as stale. */
const TERMS_VERSION = "t1"

/** What a draft is about on its shift: its material terms (swap rules, #1174), versioned. */
export function draftShiftTerms(shift: SwapShift): string {
  return `${TERMS_VERSION}:${materialTerms(shift)}`
}

/** The answer's dates as stamped: « 2099-07-10=09:00-12:00,20:00-03:00 », « …=none » (not available), « …=? » (no answer). */
type StampAnswer = Pick<AnswerForFit, "requestId" | "revision"> & { days?: AnswerForFit["days"] }

const prevDate = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

/**
 * The civil dates whose answer can cover some instant of `interval` in `timeZone`: a range belongs
 * to the date it starts on and lasts less than 24 h (src/lib/availability-assist.ts), so an instant
 * of date D is covered by a range of D or of D-1. From the day before the start to the date of the
 * last minute.
 */
export function reachDates(interval: Interval, timeZone: string): string[] {
  const first = prevDate(localParts(interval.start, timeZone).date)
  const last = localParts(Math.max(interval.start, interval.end - 60_000), timeZone).date
  const dates: string[] = []
  for (let d = first; d <= last && dates.length < 10; d = nextDate(d)) dates.push(d)
  return dates
}

/**
 * The person's answer as the review saw it: « none » (never asked); with `reach`, the request and
 * the answer of the dates that can reach the shift (« a2:… »); without, the legacy request and
 * revision (drafts stamped before the independent review, compared the old way).
 */
export function availabilityStamp(answer: StampAnswer | null, reach?: { interval: Interval; timeZone: string }): string {
  if (!answer) return "none"
  if (!reach || !answer.days) return `${answer.requestId}:${answer.revision}`
  const byDate = new Map(answer.days.map((d) => [d.date, d]))
  const [before, ...own] = reachDates(reach.interval, reach.timeZone)
  // The day before reaches the shift only by a range past midnight, and by being answered or not
  // (declared or unknown minutes): its daytime ranges are left out, so changing them changes nothing.
  const prior = byDate.get(before)
  const words = [`${before}=${prior ? prior.ranges.filter((r) => r.endTime <= r.startTime).map((r) => `${r.startTime}-${r.endTime}`).sort(compareCodeUnits).join(",") || "-" : "?"}`]
  for (const date of own) {
    const d = byDate.get(date)
    words.push(d ? `${date}=${d.ranges.map((r) => `${r.startTime}-${r.endTime}`).sort(compareCodeUnits).join(",") || "none"}` : `${date}=?`)
  }
  return `${STAMP_VERSION}:${answer.requestId}:${words.join(";")}`
}

const STAMP_VERSION = "a2"

/** The stamp to compare a stored one with: the same form (per shift, or legacy). */
export function currentStampFor(stored: string, answer: StampAnswer | null, shift: { id: string; date: Date | string; startTime: string; endTime: string }, timeZone: string): string {
  if (stored.startsWith(`${STAMP_VERSION}:`)) return availabilityStamp(answer, { interval: shiftInterval(shift, timeZone), timeZone })
  return availabilityStamp(answer && { requestId: answer.requestId, revision: answer.revision })
}

/** The stamp a draft is written with now (creation, review, proposal). */
export function draftAvailabilityStamp(answer: StampAnswer | null, shift: { id: string; date: Date | string; startTime: string; endTime: string }, timeZone: string): string {
  return availabilityStamp(answer, { interval: shiftInterval(shift, timeZone), timeZone })
}

/** Set on drafts moved by a member merge (#600): never equal to a real answer, so they need a review. */
export const MERGE_STAMP = "merge"

export type ReviewState = { stale: boolean; shiftChanged: boolean; availabilityChanged: boolean }

/** Whether a draft's review is out of date: the shift or the answer changed since. */
export function draftReviewState(draft: { shiftTerms: string; availabilityStamp: string }, current: { shiftTerms: string; availabilityStamp: string }): ReviewState {
  const shiftChanged = draft.shiftTerms !== current.shiftTerms
  const availabilityChanged = draft.availabilityStamp !== current.availabilityStamp
  return { stale: shiftChanged || availabilityChanged, shiftChanged, availabilityChanged }
}

// ── The batch ─────────────────────────────────────────────────────────────────────────────────

export type BatchShift = SwapShift & { label: string; capacity: number; occupied: number; maxPerVolunteer?: number | null }

export type BatchHeld = { id: string; status: string; shift: BatchShift }

export type BatchPerson = {
  id: string
  firstName: string
  lastName: string
  organizationId: string | null
  active: boolean
  erasedAt: Date | string | null
  mergedIntoId: string | null
  birthDate: Date | string | null
  tags: string[]
  /** The person's live registrations on the event (any live status), with their shifts. */
  held: BatchHeld[]
  /** Their answer on the event, or null when they were never asked. */
  answer: AnswerForFit | null
  /** Their stored answers on the event, by question id (#962). */
  answers?: Record<string, string[]>
  /** Their declared absences covering the batch's days (#1923). */
  absences?: AbsenceForAck[]
}

export type BatchDraft = { id: string; shiftId: string; volunteerId: string; shiftTerms: string; availabilityStamp: string; ackKey: string | null }

export type BatchInput = {
  eventId: string
  /** The event's: its words in the problems said. */
  kind: EventKind
  organizationId: string
  /** The organisation's zone: when a shift ends (« déjà terminé »). */
  timeZone: string
  /** The event's frozen availability zone and dates (src/lib/availability-assist-data.ts). */
  availability: { timeZone: string; dates: readonly string[] }
  now: Date
  drafts: readonly BatchDraft[]
  shifts: ReadonlyMap<string, BatchShift>
  people: ReadonlyMap<string, BatchPerson>
  /** Roles reserved to tags (reservedRoles), from every live shift of the event. */
  reserved: ReadonlyMap<string, string[]>
  /** Answer conditions by poste (#962), from every live shift of the event. */
  answerConditions?: ReadonlyMap<string, ReservedAnswerCondition>
  /** Limits per person and role (roleLimits), from every live shift of the event. */
  limits: ReadonlyMap<string, number>
  /** The event allows overlapping shifts (#1467): an overlap is no reason to refuse. */
  overlapsAllowed?: boolean
}

// The organisation's view (#1253): a reservation waiting for its email confirmation already holds
// the place and commits the person, like the capacity rules count it.
const LIVE = new Set<string>(BOOKED_STATUSES)
const COMMITTED = new Set<string>(COMMITTED_STATUSES)

const nameOf = (p: Pick<BatchPerson, "firstName" | "lastName">) => `${p.firstName} ${p.lastName}`.trim()
/** « Bar, Soir, samedi… » → itself; « le créneau… » → « Le créneau… ». */
const capFirst = (t: string) => t.charAt(0).toLocaleUpperCase("fr-FR") + t.slice(1)
/** « Bar, Soir, samedi 11 juillet, de 18h à 23h ». */
export const shiftWords = (s: Pick<BatchShift, "roleName" | "label" | "date" | "startTime" | "endTime">) => spokenShift(timesTexts, { roleName: s.roleName, label: s.label, date: day(s.date), startTime: s.startTime, endTime: s.endTime })

export type BatchVerdict = {
  /** Every hard refusal, the workload protection aside (the server adds its verdicts). */
  problems: DraftProblem[]
  /** The acknowledgements accepted, with their evidence, for the log (logAvailabilityAcks). */
  acknowledged: AckGiven[]
  /** Per person, the drafts that passed every check here: what the workload protection judges. */
  usable: Map<string, { draftId: string; shift: BatchShift }[]>
}

/** The problems said about one person, in messages/fr/planning/draft-answers.json. */
type PersonProblem =
  | "shift_cancelled" | "shift_unknown" | "shift_ended" | "shift_changed" | "availability_changed" | "absent_day" | "absent_span" | "already_on_shift" | "birthdate_missing"
  | "min_age" | "reserved_tags" | "reserved_answer" | "overlap_held" | "overlap_draft" | "role_limit" | "ack_missing"

/** Every hard refusal of a batch, the workload protection aside. No problem: it may be published. Pure. */
export function judgeDraftBatch(input: BatchInput): BatchVerdict {
  const say = draftTexts(input.kind)
  const problems: DraftProblem[] = []
  const acknowledged: AckGiven[] = []
  const usableOf = new Map<string, { draftId: string; shift: BatchShift }[]>()
  const byPerson = new Map<string, BatchDraft[]>()
  for (const d of input.drafts) byPerson.set(d.volunteerId, [...(byPerson.get(d.volunteerId) ?? []), d])

  // Capacity, per shift: what already holds a place, plus every draft of the batch on it.
  const perShift = new Map<string, number>()
  for (const d of input.drafts) perShift.set(d.shiftId, (perShift.get(d.shiftId) ?? 0) + 1)
  for (const [shiftId, added] of perShift) {
    const s = input.shifts.get(shiftId)
    if (!s || s.status === "cancelled") continue
    const over = s.occupied + added - s.capacity
    if (over > 0) {
      // Who is drafted there (independent review): the organiser sees whom to move without searching.
      const names = input.drafts.filter((d) => d.shiftId === shiftId).map((d) => input.people.get(d.volunteerId)).flatMap((p) => (p ? [nameOf(p)] : [])).sort((a, b) => a.localeCompare(b, "fr"))
      problems.push({
        code: "capacity", shiftId,
        message: say(names.length > 0 ? "problems.capacityNamed" : "problems.capacity", { shift: shiftWords(s), capacity: s.capacity, occupied: s.occupied, added, over, names: names.join(", ") }),
      })
    }
  }

  for (const [volunteerId, drafts] of byPerson) {
    const person = input.people.get(volunteerId)
    if (!person || !person.active || person.erasedAt || person.mergedIntoId || person.organizationId !== input.organizationId) {
      const name = person ? nameOf(person) : ""
      problems.push({ code: "person_gone", volunteerId, message: name ? say("problems.person_gone.named", { name }) : say("problems.person_gone.unnamed"), short: say("problems.person_gone.short") })
      continue
    }
    /** The problem with the person's name, and without it. */
    const said = (problem: PersonProblem, values: Record<string, string | number> = {}) => ({
      message: say(`problems.${problem}.named`, { name: nameOf(person), ...values }),
      short: capFirst(say(`problems.${problem}.short`, values)),
    })
    const live = person.held.filter((h) => LIVE.has(h.status))
    const committed = live.filter((h) => COMMITTED.has(h.status) && h.shift.status !== "cancelled")
    const usable: { draft: BatchDraft; shift: BatchShift }[] = []

    for (const draft of drafts) {
      const shift = input.shifts.get(draft.shiftId)
      const at = { draftId: draft.id, volunteerId, shiftId: draft.shiftId }
      if (!shift || shift.eventId !== input.eventId || shift.status === "cancelled") {
        problems.push({ ...at, code: "shift_cancelled", ...said(shift ? "shift_cancelled" : "shift_unknown", { shift: shift ? shiftWords(shift) : "" }) })
        continue
      }
      if (shiftEndsAt(shift, input.timeZone).getTime() <= input.now.getTime()) {
        problems.push({ ...at, code: "shift_ended", ...said("shift_ended", { shift: shiftWords(shift) }) })
        continue
      }
      const review = draftReviewState(draft, { shiftTerms: draftShiftTerms(shift), availabilityStamp: currentStampFor(draft.availabilityStamp, person.answer, shift, input.availability.timeZone) })
      if (review.shiftChanged) {
        problems.push({ ...at, code: "shift_changed", ...said("shift_changed", { shift: shiftWords(shift) }) })
        continue
      }
      if (review.availabilityChanged) {
        problems.push({ ...at, code: "availability_changed", ...said("availability_changed") })
        continue
      }
      // A declared absence (#1923): never published from a draft. The organiser who knows better
      // adds the person by hand, where the absence is acknowledged explicitly.
      const absence = absenceOn(day(shift.date), person.absences ?? [])
      if (absence) {
        problems.push({ ...at, code: "absent", ...said(absence.fromDay === absence.untilDay ? "absent_day" : "absent_span", { shift: shiftWords(shift), from: dayInSentence(absence.fromDay), until: dayInSentence(absence.untilDay) }) })
        continue
      }
      if (live.some((h) => h.shift.id === shift.id)) {
        problems.push({ ...at, code: "already_on_shift", ...said("already_on_shift", { shift: shiftWords(shift) }) })
        continue
      }
      if (shift.minAge != null) {
        if (!person.birthDate) {
          problems.push({ ...at, code: "birthdate_missing", ...said("birthdate_missing", { shift: shiftWords(shift), age: shift.minAge }) })
          continue
        }
        if (shiftsTooYoungFor(person.birthDate, [{ minAge: shift.minAge, date: shift.date }]).length > 0) {
          problems.push({ ...at, code: "min_age", ...said("min_age", { shift: shiftWords(shift), age: shift.minAge }) })
          continue
        }
      }
      const required = input.reserved.get(shift.roleName)
      if (required && !memberMayTake(person.tags, required)) {
        problems.push({ ...at, code: "reserved", ...said("reserved_tags", { role: shift.roleName, tags: required.map((tag) => say("tag", { tag })).reduce((first, second) => say("tagOr", { first, second })) }) })
        continue
      }
      const condition = input.answerConditions?.get(shift.roleName)
      if (condition && !answerValuesMatch(condition, person.answers?.[condition.questionId])) {
        problems.push({ ...at, code: "reserved", ...said("reserved_answer", { role: shift.roleName }) })
        continue
      }
      usable.push({ draft, shift })
    }

    // Overlaps: with the missions held, and between the drafts of the batch (each pair once).
    for (let i = 0; i < usable.length; i++) {
      const { draft, shift } = usable[i]
      const held = committed.find((h) => shiftsClash(h.shift, shift, input.overlapsAllowed))
      if (held) {
        problems.push({ draftId: draft.id, volunteerId, shiftId: shift.id, code: "overlap", ...said("overlap_held", { shift: shiftWords(shift), other: shiftWords(held.shift) }) })
        continue
      }
      for (let j = i + 1; j < usable.length; j++) {
        if (shiftsClash(usable[j].shift, shift, input.overlapsAllowed)) {
          problems.push({ draftId: draft.id, volunteerId, shiftId: shift.id, code: "overlap", ...said("overlap_draft", { shift: shiftWords(shift), other: shiftWords(usable[j].shift) }) })
        }
      }
    }

    // The limit per person of a poste (#466): what is held, plus the whole batch.
    for (const b of roleLimitBreaches(usable.map((u) => u.shift), live.map((h) => h.shift), new Map(input.limits))) {
      problems.push({ volunteerId, code: "role_limit", ...said("role_limit", { role: b.roleName, max: b.max, held: b.held, asked: b.asked }) })
    }

    // Outside declared availability: the draft's own acknowledgement, checked on the current answer.
    const acks = judgeAvailabilityAcks({
      eventId: input.eventId,
      volunteerId,
      shifts: usable.map((u) => ({ id: u.shift.id, date: u.shift.date, startTime: u.shift.startTime, endTime: u.shift.endTime, name: u.shift.label && u.shift.label !== u.shift.roleName ? `${u.shift.roleName} · ${u.shift.label}` : u.shift.roleName })),
      answer: person.answer,
      eventDates: input.availability.dates,
      timeZone: input.availability.timeZone,
      acks: usable.map((u) => u.draft.ackKey).filter((k): k is string => !!k),
    })
    for (const m of acks.missing) {
      const u = usable.find((x) => x.shift.id === m.shiftId)!
      problems.push({ draftId: u.draft.id, volunteerId, shiftId: m.shiftId, code: "ack_missing", ...said("ack_missing", { shift: shiftWords(u.shift) }) })
    }
    acknowledged.push(...acks.acknowledged)
    usableOf.set(volunteerId, usable.map((u) => ({ draftId: u.draft.id, shift: u.shift })))
  }
  return { problems, acknowledged, usable: usableOf }
}

/** The refusal's lead sentence: how many problems, and that nothing was published (the list follows, never repeated here). */
export function publicationRefusalText(problems: readonly DraftProblem[]): string {
  return draftsTexts("refusal", { count: problems.length })
}

/** When the selection sent no longer matches the drafts (edited, discarded or published meanwhile). */
export const DRAFTS_CHANGED_TEXT = () => draftsTexts("changed")

/** The same idempotency key sent again for another selection. */
export const PUBLICATION_KEY_REUSED_TEXT = () => draftsTexts("keyReused")

/** The canonical form of a selection, hashed by the server to tell a retry from another request. */
export function selectionCanonical(drafts: readonly { id: string; revision: number }[]): string {
  return [...drafts].map((d) => `${d.id}:${d.revision}`).sort(compareCodeUnits).join(",")
}
