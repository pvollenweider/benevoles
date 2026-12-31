// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import type { ProposalOperation, ProposalPreview } from "@/lib/mcp-change-proposals"
import { parsedQuestion, questionRefId } from "@/lib/mcp-question-ops"
import { conditionText, type QuestionType } from "@/lib/event-questions"
import { scopeLogText } from "@/lib/question-scope"
import { plural } from "./plural"

/**
 * What the organiser reads before applying event changes an MCP assistant proposed (#1742,
 * lot 5a). Computed by the server from the stored operations and the event as it is now, never
 * from text the assistant wrote about them: the labels and instructions it wrote are shown as
 * data, the rest is the application's own wording. Pure, so tested on its own.
 */

/** The type of a proposed question, in the French this server-made review is written in. */
const PROPOSED_TYPE: Record<QuestionType, string> = { text: "Texte court", yesno: "Oui / non", single: "Choix unique", multiple: "Choix multiple", number: "Nombre" }

export type ReviewShift = { id: string; roleName: string; label: string; date: Date; startTime: string; endTime: string; capacity: number; minVolunteers: number | null; waitlistEnabled: boolean; requiresApproval: boolean; instructions: string | null; sectorName: string | null }

export type ReviewSectorLine = { kind: "created"; name: string } | { kind: "renamed"; from: string; to: string }
export type ReviewCreatedShift = { roleName: string; day: string; hours: string; label: string; capacity: number; minimum: string; sector: string; options: string[] }
export type ReviewEditedShift = { shiftId: string; heading: string; changes: { field: string; from: string; to: string }[]; people: number; reschedules: boolean }

/** A new event (lot 5b): its fields as the organiser reads them, texts the assistant wrote shown as written. */
export type ReviewNewEvent = { title: string; days: string; fields: { field: string; value: string }[] }

/** A sign-up question added (lot 5c): label and choices as the assistant wrote them. */
export type ReviewQuestion = { label: string; details: string[] }

export type ProposalReview = { event: ReviewNewEvent | null; sectors: ReviewSectorLine[]; created: ReviewCreatedShift[]; edited: ReviewEditedShift[]; questions: ReviewQuestion[]; rescheduledPeople: number }

const longDay = (iso: string) => dateText(new Date(`${iso}T00:00:00Z`), "fr", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
const dayOf = (d: Date) => d.toISOString().slice(0, 10)
const hours = (start: string, end: string) => `${start}–${end}${end <= start ? " (jusqu'au lendemain)" : ""}`
const SCHEDULE = new Set(["date", "startTime", "endTime"])
const yesNo = (b: boolean) => (b ? "oui" : "non")
const localMoment = (v: string) => `${longDay(v.slice(0, 10))} à ${v.slice(11, 16)}`

/** « samedi 4 juillet » or « du samedi 4 au dimanche 5 juillet » as two long days. */
function eventDays(start: string, end: string): string {
  return start === end ? longDay(start) : `du ${longDay(start)} au ${longDay(end)}`
}

function cancelDeadline(days: number | null | undefined, hours: number | null | undefined): string | null {
  if (!days && !hours) return null
  const parts = [days ? `${days} jour${days > 1 ? "s" : ""}` : null, hours ? `${hours} heure${hours > 1 ? "s" : ""}` : null].filter(Boolean)
  return `jusqu'à ${parts.join(" et ")} avant le créneau`
}

const FIELD_LABEL: Record<string, string> = {
  label: "Libellé", date: "Jour", startTime: "Début", endTime: "Fin", capacity: "Places", minVolunteers: "Minimum",
  waitlistEnabled: "Liste d'attente", requiresApproval: "Inscription à valider", instructions: "Consignes",
}

function shown(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return field === "minVolunteers" ? "aucun" : "aucune"
  if (field === "date") return longDay(String(value))
  if (typeof value === "boolean") return yesNo(value)
  return String(value)
}

/**
 * Builds the review. `shifts` are the shifts edited, `sectors` the event's sectors (for names),
 * `questions` the event's active questions (for the label of a follow-up's parent).
 */
export function proposalReview(operations: ProposalOperation[], shifts: ReviewShift[], sectors: { id: string; name: string }[], people: Record<string, number>, questions: { id: string; label: string }[] = []): ProposalReview {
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
      const details = [PROPOSED_TYPE[q.type as QuestionType], q.required ? "obligatoire" : "facultative"]
      if (q.options.length) details.push(`choix : ${q.options.join(", ")}`)
      if (q.type === "number") details.push(q.maxValue === null ? `nombre à partir de ${q.minValue ?? 0}` : `nombre de ${q.minValue ?? 0} à ${q.maxValue}`)
      if (q.parentId) details.push(conditionText(q.showIfValues ?? [], questionLabel.get(q.parentId) ?? "une question introuvable").replace(/^Si /, "seulement si "))
      else if (q.displayScope) details.push(`posée à : ${scopeLogText({ displayScope: q.displayScope, displayRoleNames: q.displayRoleNames ?? [] })}`)
      if (q.roleName) details.push(`poste : ${q.roleName}`)
      review.questions.push({ label: q.label, details })
    } else if (o.op === "create_event") {
      const fields: { field: string; value: string }[] = []
      if (o.location) fields.push({ field: "Lieu", value: o.location })
      if (o.description) fields.push({ field: "Description", value: o.description })
      if (o.publicInstructions) fields.push({ field: "Informations pratiques", value: o.publicInstructions })
      if (o.registrationOpensAt) fields.push({ field: "Ouverture des inscriptions", value: localMoment(o.registrationOpensAt) })
      if (o.registrationClosesAt) fields.push({ field: "Fermeture des inscriptions", value: localMoment(o.registrationClosesAt) })
      if (o.requirePhone) fields.push({ field: "Téléphone obligatoire", value: "oui" })
      const deadline = cancelDeadline(o.cancelDeadlineDays, o.cancelDeadlineHours)
      if (deadline) fields.push({ field: "Annulation par le bénévole", value: deadline })
      review.event = { title: o.title.trim(), days: eventDays(o.startDate, o.endDate), fields }
    } else if (o.op === "create_sector") {
      refName.set(o.ref, o.name.trim())
      review.sectors.push({ kind: "created", name: o.name.trim() })
    } else if (o.op === "rename_sector") {
      review.sectors.push({ kind: "renamed", from: sectorName.get(o.sectorId) ?? "?", to: o.name.trim() })
    } else if (o.op === "create_shift") {
      const options = [o.waitlistEnabled ? "liste d'attente" : null, o.requiresApproval ? "inscription à valider" : null, o.instructions ? `consignes : ${o.instructions}` : null].filter((x): x is string => x !== null)
      review.created.push({
        roleName: o.roleName, day: longDay(o.date), hours: hours(o.startTime, o.endTime), label: o.label, capacity: o.capacity,
        minimum: o.minVolunteers ? String(o.minVolunteers) : "aucun",
        sector: o.sectorRef ? refName.get(o.sectorRef) ?? "?" : o.sectorId ? sectorName.get(o.sectorId) ?? "?" : "celui du poste",
        options,
      })
    } else {
      const s = byId.get(o.shiftId)
      if (!s) continue
      const current: Record<string, unknown> = { label: s.label, date: dayOf(s.date), startTime: s.startTime, endTime: s.endTime, capacity: s.capacity, minVolunteers: s.minVolunteers, waitlistEnabled: s.waitlistEnabled, requiresApproval: s.requiresApproval, instructions: s.instructions }
      const reschedules = (o.set.date !== undefined && o.set.date !== current.date) || (o.set.startTime !== undefined && o.set.startTime !== s.startTime) || (o.set.endTime !== undefined && o.set.endTime !== s.endTime)
      // Day and hours read as one before → after, so a moved end never hides the day it falls on.
      const when = (date: string, start: string, end: string) => `${longDay(date)}, ${hours(start, end)}`
      const changes = Object.entries(o.set)
        .filter(([field, value]) => !SCHEDULE.has(field) && value !== undefined && (current[field] ?? null) !== (value ?? null))
        .map(([field, value]) => ({ field: FIELD_LABEL[field] ?? field, from: shown(field, current[field]), to: shown(field, value) }))
      if (reschedules) {
        const date = dayOf(s.date)
        changes.unshift({ field: "Horaire", from: when(date, s.startTime, s.endTime), to: when(o.set.date ?? date, o.set.startTime ?? s.startTime, o.set.endTime ?? s.endTime) })
      }
      const count = people[s.id] ?? 0
      if (reschedules) review.rescheduledPeople += count
      review.edited.push({ shiftId: s.id, heading: `${s.roleName}${s.label ? ` · ${s.label}` : ""}, ${longDay(dayOf(s.date))}, ${hours(s.startTime, s.endTime)}`, changes, people: count, reschedules })
    }
  }
  return review
}


/** One line for the overview card: « 3 créneaux ajoutés, 2 modifiés, 1 secteur créé ». */
export function proposalSummary(p: ProposalPreview): string {
  const parts = [
    p.eventCreated ? `nouvel événement « ${p.eventCreated.title} »` : null,
    p.shiftsCreated ? plural(p.shiftsCreated, "créneau ajouté", "créneaux ajoutés") : null,
    p.shiftsEdited ? (p.shiftsCreated ? plural(p.shiftsEdited, "modifié", "modifiés") : plural(p.shiftsEdited, "créneau modifié", "créneaux modifiés")) : null,
    p.sectorsCreated ? plural(p.sectorsCreated, "secteur créé", "secteurs créés") : null,
    p.sectorsRenamed ? plural(p.sectorsRenamed, "secteur renommé", "secteurs renommés") : null,
    p.questionsCreated ? plural(p.questionsCreated, "question d'inscription ajoutée", "questions d'inscription ajoutées") : null,
  ].filter((x): x is string => x !== null)
  if (!parts.length) return "Aucun changement."
  const text = parts.join(", ")
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`
}

/** After applying: « Changements appliqués : 3 créneaux ajoutés, 2 modifiés. 3 emails envoyés. » */
export function appliedSentence(r: { eventCreated?: boolean; created: number; edited: number; sectors: number; questions?: number; notified: number }): string {
  const parts = [
    r.created ? plural(r.created, "créneau ajouté", "créneaux ajoutés") : null,
    r.edited ? plural(r.edited, "créneau modifié", "créneaux modifiés") : null,
    r.sectors ? (r.eventCreated ? plural(r.sectors, "secteur créé", "secteurs créés") : plural(r.sectors, "secteur créé ou renommé", "secteurs créés ou renommés")) : null,
    r.questions ? plural(r.questions, "question d'inscription ajoutée", "questions d'inscription ajoutées") : null,
  ].filter((x): x is string => x !== null)
  const mails = r.notified ? ` ${plural(r.notified, "email part", "emails partent")} vers les personnes dont l'horaire change.` : ""
  if (r.eventCreated) return `Événement créé en brouillon${parts.length ? ` : ${parts.join(", ")}` : ""}. Il n'est pas publié : relisez-le, puis publiez-le quand il est prêt.`
  return `Changements appliqués : ${parts.join(", ") || "rien à changer"}.${mails}`
}

/** « 16 décembre à 15:44 », in the organisation's zone: written out, never « 16 déc. ». */
export function proposalMoment(d: Date, timeZone: string): string {
  const date = dateText(d, "fr", { timeZone, day: "numeric", month: "long" })
  const time = dateText(d, "fr", { timeZone, hour: "2-digit", minute: "2-digit" })
  return `${date} à ${time}`
}

/** « 15 janvier », the day an unapplied proposal is deleted. */
export function proposalExpiry(d: Date, timeZone: string): string {
  return dateText(d, "fr", { timeZone, day: "numeric", month: "long" })
}
