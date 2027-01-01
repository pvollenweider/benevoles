// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import type { ProposalOperation, ProposalPreview } from "@/lib/mcp-change-proposals"
import { parsedQuestion, questionRefId } from "@/lib/mcp-question-ops"
import type { QuestionType } from "@/lib/event-questions"
import { scopeRoles } from "@/lib/question-scope"
import type { useTranslations } from "next-intl"

/**
 * What the organiser reads before applying event changes an MCP assistant proposed (#1742,
 * lot 5a). Computed by the server from the stored operations and the event as it is now, never
 * from text the assistant wrote about them: the labels and instructions it wrote are shown as
 * data, the rest is the application's own wording (view `assistantReview`, given by the page or,
 * for what an assistant reads, in French). Pure, so tested on its own. On the server only.
 */
export type AssistantReviewTexts = ReturnType<typeof useTranslations<"assistantReview">>

export type ReviewShift = { id: string; roleName: string; label: string; date: Date; startTime: string; endTime: string; capacity: number; minVolunteers: number | null; waitlistEnabled: boolean; requiresApproval: boolean; instructions: string | null; sectorName: string | null }

export type ReviewSectorLine = { kind: "created"; name: string } | { kind: "renamed"; from: string; to: string }
export type ReviewCreatedShift = { roleName: string; day: string; hours: string; label: string; capacity: number; minimum: string; sector: string; options: string[] }
export type ReviewEditedShift = { shiftId: string; heading: string; changes: { field: string; from: string; to: string }[]; people: number; reschedules: boolean }

/** A new event (lot 5b): its fields as the organiser reads them, texts the assistant wrote shown as written. */
export type ReviewNewEvent = { title: string; days: string; fields: { field: string; value: string }[] }

/** A sign-up question added (lot 5c): label and choices as the assistant wrote them. */
export type ReviewQuestion = { label: string; details: string[] }

export type ProposalReview = { event: ReviewNewEvent | null; sectors: ReviewSectorLine[]; created: ReviewCreatedShift[]; edited: ReviewEditedShift[]; questions: ReviewQuestion[]; rescheduledPeople: number }

const longDay = (iso: string) => dateText(new Date(`${iso}T00:00:00Z`), currentLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
const dayOf = (d: Date) => d.toISOString().slice(0, 10)
const hours = (t: AssistantReviewTexts, start: string, end: string) => t(end <= start ? "hours.nextDay" : "hours.same", { start, end })
const SCHEDULE = new Set(["date", "startTime", "endTime"])
const localMoment = (t: AssistantReviewTexts, v: string) => t("day.moment", { day: longDay(v.slice(0, 10)), time: v.slice(11, 16) })

/** « samedi 4 juillet » or « du samedi 4 au dimanche 5 juillet » as two long days. */
function eventDays(t: AssistantReviewTexts, start: string, end: string): string {
  return start === end ? longDay(start) : t("day.range", { start: longDay(start), end: longDay(end) })
}

function cancelDeadline(t: AssistantReviewTexts, days: number | null | undefined, hours: number | null | undefined): string | null {
  if (days && hours) return t("event.cancelDaysAndHours", { days, hours })
  if (days) return t("event.cancelDays", { count: days })
  return hours ? t("event.cancelHours", { count: hours }) : null
}

/** The fields of a shift an edit may change, apart from its day and hours. */
type EditedField = "label" | "capacity" | "minVolunteers" | "waitlistEnabled" | "requiresApproval" | "instructions"

function shown(t: AssistantReviewTexts, field: EditedField, value: unknown): string {
  if (value === null || value === undefined || value === "") return t(field === "minVolunteers" ? "shift.noMinimum" : "shift.nothing")
  if (typeof value === "boolean") return t(value ? "yes" : "no")
  return String(value)
}

/** Who a proposed question is asked to, when the assistant set it. */
function askedTo(t: AssistantReviewTexts, q: { displayScope: string; displayRoleNames: string[] }): string {
  const roles = scopeRoles(q)
  if (roles === null) return t("question.everyone")
  return roles.length ? t("question.roles", { roles: roles.join(", ") }) : t("question.nobody")
}

/**
 * Builds the review. `shifts` are the shifts edited, `sectors` the event's sectors (for names),
 * `questions` the event's active questions (for the label of a follow-up's parent).
 */
export function proposalReview(t: AssistantReviewTexts, operations: ProposalOperation[], shifts: ReviewShift[], sectors: { id: string; name: string }[], people: Record<string, number>, questions: { id: string; label: string }[] = []): ProposalReview {
  const byId = new Map(shifts.map((s) => [s.id, s]))
  const sectorName = new Map(sectors.map((s) => [s.id, s.name]))
  const refName = new Map<string, string>()
  const review: ProposalReview = { event: null, sectors: [], created: [], edited: [], questions: [], rescheduledPeople: 0 }
  const questionLabel = new Map(questions.map((q) => [q.id, q.label]))

  for (const o of operations) {
    if (o.op === "create_question") {
      const parsed = parsedQuestion(o)
      if (!parsed.ok) continue
      const q = parsed.question
      if (o.ref) questionLabel.set(questionRefId(o.ref), q.label)
      const details = [t(`question.type.${q.type as QuestionType}`), t(q.required ? "question.required" : "question.optional")]
      if (q.options.length) details.push(t("question.choices", { choices: q.options.join(", ") }))
      if (q.type === "number") details.push(q.maxValue === null || q.maxValue === undefined ? t("question.from", { min: String(q.minValue ?? 0) }) : t("question.between", { min: String(q.minValue ?? 0), max: String(q.maxValue) }))
      if (q.parentId) details.push(t("question.onlyIf", { choices: (q.showIfValues ?? []).map((choice) => t("question.choice", { choice })).join(t("question.or")), question: questionLabel.get(q.parentId) ?? t("question.unknown") }))
      else if (q.displayScope) details.push(askedTo(t, { displayScope: q.displayScope, displayRoleNames: q.displayRoleNames ?? [] }))
      if (q.roleName) details.push(t("question.role", { role: q.roleName }))
      review.questions.push({ label: q.label, details })
    } else if (o.op === "create_event") {
      const fields: { field: string; value: string }[] = []
      if (o.location) fields.push({ field: t("event.location"), value: o.location })
      if (o.description) fields.push({ field: t("event.description"), value: o.description })
      if (o.publicInstructions) fields.push({ field: t("event.instructions"), value: o.publicInstructions })
      if (o.registrationOpensAt) fields.push({ field: t("event.opens"), value: localMoment(t, o.registrationOpensAt) })
      if (o.registrationClosesAt) fields.push({ field: t("event.closes"), value: localMoment(t, o.registrationClosesAt) })
      if (o.requirePhone) fields.push({ field: t("event.phone"), value: t("yes") })
      const deadline = cancelDeadline(t, o.cancelDeadlineDays, o.cancelDeadlineHours)
      if (deadline) fields.push({ field: t("event.cancel"), value: deadline })
      review.event = { title: o.title.trim(), days: eventDays(t, o.startDate, o.endDate), fields }
    } else if (o.op === "create_sector") {
      refName.set(o.ref, o.name.trim())
      review.sectors.push({ kind: "created", name: o.name.trim() })
    } else if (o.op === "rename_sector") {
      review.sectors.push({ kind: "renamed", from: sectorName.get(o.sectorId) ?? "?", to: o.name.trim() })
    } else if (o.op === "create_shift") {
      const options = [o.waitlistEnabled ? t("options.waitlist") : null, o.requiresApproval ? t("options.approval") : null, o.instructions ? t("options.instructions", { instructions: o.instructions }) : null].filter((x): x is string => x !== null)
      review.created.push({
        roleName: o.roleName, day: longDay(o.date), hours: hours(t, o.startTime, o.endTime), label: o.label, capacity: o.capacity,
        minimum: o.minVolunteers ? String(o.minVolunteers) : t("shift.noMinimum"),
        sector: o.sectorRef ? refName.get(o.sectorRef) ?? "?" : o.sectorId ? sectorName.get(o.sectorId) ?? "?" : t("shift.sectorOfPoste"),
        options,
      })
    } else {
      const s = byId.get(o.shiftId)
      if (!s) continue
      const current: Record<string, unknown> = { label: s.label, date: dayOf(s.date), startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, minVolunteers: s.minVolunteers, waitlistEnabled: s.waitlistEnabled, requiresApproval: s.requiresApproval, instructions: s.instructions }
      const reschedules = (o.set.date !== undefined && o.set.date !== current.date) || (o.set.startTime !== undefined && o.set.startTime !== s.startTime) || (o.set.endTime !== undefined && o.set.endTime !== s.endTime)
      // Day and hours read as one before → after, so a moved end never hides the day it falls on.
      const when = (date: string, start: string, end: string) => t("hours.when", { day: longDay(date), hours: hours(t, start, end) })
      const changes = Object.entries(o.set)
        .filter(([field, value]) => !SCHEDULE.has(field) && value !== undefined && (current[field] ?? null) !== (value ?? null))
        .map(([field, value]) => ({ field: t(`shift.${field as EditedField}`), from: shown(t, field as EditedField, current[field]), to: shown(t, field as EditedField, value) }))
      if (reschedules) {
        const date = dayOf(s.date)
        changes.unshift({ field: t("shift.schedule"), from: when(date, s.startTime, s.endTime), to: when(o.set.date ?? date, o.set.startTime ?? s.startTime, o.set.endTime ?? s.endTime) })
      }
      const count = people[s.id] ?? 0
      if (reschedules) review.rescheduledPeople += count
      review.edited.push({ shiftId: s.id, heading: t("hours.shift", { shift: `${s.roleName}${s.label ? ` · ${s.label}` : ""}`, day: longDay(dayOf(s.date)), hours: hours(t, s.startTime, s.endTime) }), changes, people: count, reschedules })
    }
  }
  return review
}


/** One line for the overview card: « 3 créneaux ajoutés, 2 modifiés, 1 secteur créé ». */
export function proposalSummary(t: AssistantReviewTexts, p: ProposalPreview): string {
  const parts = [
    p.eventCreated ? t("summary.event", { title: p.eventCreated.title }) : null,
    p.shiftsCreated ? t("summary.created", { count: p.shiftsCreated }) : null,
    p.shiftsEdited ? t(p.shiftsCreated ? "summary.alsoEdited" : "summary.edited", { count: p.shiftsEdited }) : null,
    p.sectorsCreated ? t("summary.sectorsCreated", { count: p.sectorsCreated }) : null,
    p.sectorsRenamed ? t("summary.sectorsRenamed", { count: p.sectorsRenamed }) : null,
    p.questionsCreated ? t("summary.questions", { count: p.questionsCreated }) : null,
  ].filter((x): x is string => x !== null)
  if (!parts.length) return t("summary.none")
  const text = parts.join(", ")
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`
}

/** « 16 décembre à 15:44 », in the organisation's zone: written out, never « 16 déc. ». */
export function proposalMoment(t: AssistantReviewTexts, d: Date, timeZone: string): string {
  const time = dateText(d, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit" })
  return t("day.moment", { day: proposalExpiry(d, timeZone), time })
}

/** « 15 janvier », the day an unapplied proposal is deleted. */
export function proposalExpiry(d: Date, timeZone: string): string {
  return dateText(d, currentLocale(), { timeZone, day: "numeric", month: "long" })
}
