// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Turns EventLog entries into readable sentences (eventLogEntries). Two levels:
 *   - `describeEntry`: one line, used in the explorer list.
 *   - `narrateChain`: a causal chain (from getCausalChain) as a short story, following
 *     causedByLogId links only — it never infers a connection from timing/proximity, so a
 *     chain that happens to have gaps just reads as a sequence of separate sentences instead
 *     of inventing a "which caused" that isn't backed by data.
 */
import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import type { EventLogEntry, ShiftLabel } from "./event-log-read"
import { APP_TIME_ZONE } from "./time-zone"
import { logValueLabel, type LogTexts } from "./log-value-labels"
import { fmtDuration } from "./signup-recap"
import { textForCode } from "./text-for-code"

const dateFmt = (d: Date) => dateText(d, currentLocale(), { timeZone: "UTC", day: "numeric", month: "long" })

/** The evidence, then the action the acknowledgement was given for (#1146, lot B), as stored in `via`. */
function withVia(t: LogTexts, evidence: string, code: unknown): string {
  const via = typeof code === "string" ? textForCode(t, "evidence.via", code) : undefined
  return via ? t("evidence.how", { evidence, via }) : evidence
}

/**
 * The evidence of an availability acknowledgement (src/lib/availability-assist.ts
 * availabilityAckChanges): « pas disponible 1 h 30 sur 6 h (acceptation d'une demande) ». Never
 * the ranges, which the entry does not hold.
 */
export function ackEvidenceText(t: LogTexts, v: unknown): string | null {
  if (!v || typeof v !== "object") return null
  const e = v as { via?: unknown; outsideMinutes?: unknown; totalMinutes?: unknown }
  if (typeof e.outsideMinutes !== "number" || typeof e.totalMinutes !== "number") return null
  return withVia(t, t("evidence.unavailable", { outside: fmtDuration(e.outsideMinutes), total: fmtDuration(e.totalMinutes) }), e.via)
}

/**
 * The evidence of an absence acknowledgement (#1923, absenceAckChanges): « absence du 2031-03-03
 * au 2031-03-06 (ajout à la main) », dates only, never a reason (none is asked).
 */
export function absenceAckEvidenceText(t: LogTexts, v: unknown): string | null {
  if (!v || typeof v !== "object") return null
  const e = v as { via?: unknown; fromDay?: unknown; untilDay?: unknown }
  if (typeof e.fromDay !== "string" || typeof e.untilDay !== "string") return null
  const day = (iso: string) => dateFmt(new Date(`${iso}T12:00:00Z`))
  return withVia(t, e.fromDay === e.untilDay ? t("evidence.absentOn", { day: day(e.fromDay) }) : t("evidence.absentFrom", { from: day(e.fromDay), to: day(e.untilDay) }), e.via)
}

function fmtValue(t: LogTexts, v: unknown): string {
  if (v === null || v === undefined) return t("values.none")
  if (typeof v === "boolean") return v ? t("values.yes") : t("values.no")
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return dateFmt(new Date(v))
  return String(v)
}

/**
 * `shiftLabels` resolves the `shiftId` field's raw id to a readable label (see
 * event-log-read.ts's resolveShiftLabels) — e.g. "créneau : — → Bar · 25/06 18:15–19:00" instead
 * of a raw cuid. Falls back to the id itself when not found (shift deleted, or map not passed),
 * which doubles as a de facto "debug mode": pass no map and ids show as-is.
 *
 * A `shiftId` entry with `from === to` is dropped from the diff list on purpose: some write
 * paths (e.g. a cancellation) record it unchanged, purely so `describeEntry`/`narrateChain` can
 * name the shift in their sentence (see `shiftPhrase` below) — it would be misleading to also
 * show it here as if it were a real change.
 *
 * Known stored values (statuses, source, publication status) read in French, see
 * log-value-labels.ts (#929); `entityType` tells a shift's `status` from a registration's.
 */
export function describeChanges(t: LogTexts, changes: EventLogEntry["changes"], shiftLabels?: Record<string, ShiftLabel>, entityType?: string): string[] {
  if (!changes) return []
  return Object.entries(changes)
    .filter(([field, { from, to }]) => (field !== "shiftId" && field !== "question") || from !== to)
    .map(([field, { from, to }]) => {
      const label = textForCode(t, "fields", field) ?? field
      const fmt = (v: unknown) =>
        field === "shiftId" && typeof v === "string" ? shiftLabels?.[v]?.compact ?? v
        // An admin account deleted since: its id says nothing to the reader.
        : field === "ownerId" && typeof v === "string" ? shiftLabels?.[v]?.compact ?? t("values.deletedAccount")
        : field === "isListed" ? (v === true ? t("values.listed") : v === false ? t("values.unlisted") : String(v))
        : field === "answer" && (v === null || v === undefined) ? t("values.noAnswer")
        : field === "checkedInAt" && v === "set" ? t("values.checkedIn")
        : field === "availabilityAck" && v !== null && v !== undefined ? ackEvidenceText(t, v) ?? t("values.confirmed")
        : field === "absenceAck" && v !== null && v !== undefined ? absenceAckEvidenceText(t, v) ?? t("values.confirmed")
        : logValueLabel(t, field, v, entityType) ?? fmtValue(t, v)
      return t("change", { field: label, from: fmt(from), to: fmt(to) })
    })
}

/** The shift a Registration entry's `changes.shiftId` refers to, in prose form, or null. */
function shiftPhrase(entry: Pick<EventLogEntry, "changes">, shiftLabels?: Record<string, ShiftLabel>): string | null {
  const field = entry.changes?.shiftId
  const shiftId = field ? (typeof field.to === "string" ? field.to : field.from) : undefined
  if (typeof shiftId !== "string") return null
  return shiftLabels?.[shiftId]?.prose || null
}

/** Actions whose sentence benefits from naming which shift it's about (registration.* mostly). */
const SHIFT_AWARE_ACTIONS = new Set([
  "registration.created", "registration.cancelled", "registration.restored", "registration.waitlist_joined",
  "registration.waitlist_offered", "registration.waitlist_confirmed", "registration.baseline",
  "registration.checked_in", "registration.check_in_undone",
  "registration.marked_absent", "registration.absence_undone",
  "registration.marked_left_early", "registration.departure_undone",
  "registration.marked_outside_volunteering", "registration.counted_as_volunteering",
  "registration.requested", "registration.accepted", "registration.refused", "registration.swapped",
  "registration.confirmation_requested", "registration.confirmed_by_email",
  "registration.availability_acknowledged", "registration.absence_acknowledged",
  "shiftdecline.declined",
])

/**
 * One sentence per action written to EventLog (eventLogEntries, « actions »). Every code logged
 * anywhere must have one: src/lib/__tests__/log-action-labels.test.ts scans the source and fails
 * on a missing entry (#704). A `*.baseline` one is not a real event: a snapshot of the state of
 * entities that predate logging (see the baseline endpoint), worded as an observation.
 */
function buildSentence(t: LogTexts, entry: Pick<EventLogEntry, "action" | "actorLabel" | "changes">, shiftLabels?: Record<string, ShiftLabel>): string {
  const actor = entry.actorLabel
  // The question an answer change is about (#984), named by its label at the time: « … à « Repas ? » ».
  const question = entry.action === "question.answer_changed" ? entry.changes?.question?.to : undefined
  const sentence = typeof question === "string" && question ? t("answerChanged", { actor, question })
    : textForCode(t, "actions", entry.action) !== undefined ? t(`actions.${entry.action}` as "actions.shift.created", { actor })
    : t("unknownAction", { actor, action: entry.action })
  const shift = SHIFT_AWARE_ACTIONS.has(entry.action) ? shiftPhrase(entry, shiftLabels) : null
  return shift ? t("forShift", { sentence, shift }) : sentence
}

/** One-line description of a single entry, for the explorer list. */
export function describeEntry(t: LogTexts, entry: Pick<EventLogEntry, "action" | "actorLabel" | "changes">, shiftLabels?: Record<string, ShiftLabel>): string {
  const sentence = buildSentence(t, entry, shiftLabels)
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

/**
 * Renders a causal chain (oldest first, as returned by getCausalChain) as connected
 * sentences. Consecutive entries linked by causedByLogId get a connector phrase; entries with
 * no causal link to the previous one start a new sentence with their own timestamp instead of
 * being glued on with an invented "then". Days and times are in `timeZone`, the organization's
 * (#344): this also runs in the browser, whose own zone may differ.
 */
export function narrateChain(t: LogTexts, chain: EventLogEntry[], shiftLabels?: Record<string, ShiftLabel>, timeZone: string = APP_TIME_ZONE): string {
  if (chain.length === 0) return ""

  const dayFmt = (d: Date) => dateText(d, currentLocale(), { timeZone, day: "numeric", month: "long" })
  const dateTimeFmt = (d: Date) => dateText(d, currentLocale(), { timeZone, day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })
  const timeFmt = (d: Date) => dateText(d, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit" })

  const byId = new Map(chain.map((e) => [e.id, e]))
  const parts: string[] = []
  let lastDay = ""

  chain.forEach((entry, i) => {
    const day = dayFmt(entry.createdAt)
    const sentence = buildSentence(t, entry, shiftLabels)
    const causedByPrevious = i > 0 && entry.causedByLogId != null && byId.get(entry.causedByLogId)?.id === chain[i - 1].id

    if (causedByPrevious) {
      // Continues the previous sentence with a colon rather than folding case: the sentence
      // may start with a person's name (proper noun), which a lowercase-and-splice would break.
      const story = parts[parts.length - 1]
      parts[parts.length - 1] = entry.action === "registration.waitlist_offered"
        ? t("story.offered", { story, name: entry.actorType === "system" ? t("story.nextInLine") : entry.actorLabel })
        : t("story.caused", { story, sentence })
      lastDay = day
      return
    }

    const withTime = day !== lastDay
      ? t("story.first", { moment: dateTimeFmt(entry.createdAt), sentence })
      : t("story.next", { sentence: `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}`, time: timeFmt(entry.createdAt) })
    parts.push(withTime)
    lastDay = day
  })

  return parts.join(" ")
}
