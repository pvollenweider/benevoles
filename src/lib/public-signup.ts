// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { minimumAgeText, shiftsTooYoungFor } from "./utils"
import { ROSTER_CHOICE_MISSING } from "./shift-roster-text"
import { shiftsClash } from "./shift-overlap"
import { shiftsOverlap } from "./utils"
import { tooLongSignupField } from "./signup-limits"
import { answerConditionProblems, answerConditionRefusal, rawAnswerValues, type ReservedAnswerCondition } from "./role-answer"
import { INSTANCE_OPERATOR_PATH, isHostedService } from "@/lib/site"
import { isVolunteerConventionAsked } from "./volunteer-charter"

/**
 * Pure logic of the public sign-up page (EventPageClient), kept out of the component so it can
 * be tested on its own (#291): which shifts can be picked, which ones clash, form validation,
 * and the "my registrations" session restored from a management token.
 */

export type SignupShift = {
  id: string
  /** The poste (Shift.roleName), for the answer condition shared by its shifts (#962). */
  roleName?: string
  label: string
  date: string
  startTime: string
  endTime: string
  status: string
  waitlistEnabled: boolean
  minAge: number | null
  /** Reserved to an answer (#962): shown on the bar, checked at validation. */
  reservedAnswer?: { questionId: string; questionLabel: string; answers: string[] } | null
  /** Its role may overlap another shift (#986): never a conflict. */
  overlapAllowed?: boolean
}

/** The answer conditions of the selected shifts, by role (shared by a poste's shifts, #962). */
function conditionsOf(shifts: SignupShift[]): Map<string, ReservedAnswerCondition> {
  const out = new Map<string, ReservedAnswerCondition>()
  for (const s of shifts) {
    if (s.reservedAnswer) out.set(s.roleName ?? "", { questionId: s.reservedAnswer.questionId, answers: s.reservedAnswer.answers })
  }
  return out
}

/**
 * The selected shifts whose role's answer condition the form does not satisfy (#962): refused at
 * validation, next to the question and the shift. The stored answer of a known volunteer is in
 * `answers` too, so changing it makes the shift bookable.
 */
export function signupAnswerConditionProblems(shifts: SignupShift[], answers: Record<string, unknown> | undefined) {
  const values = new Map(Object.entries(answers ?? {}).map(([id, v]) => [id, rawAnswerValues(v)]))
  return answerConditionProblems(shifts.map((s) => ({ ...s, roleName: s.roleName ?? "" })), conditionsOf(shifts), values)
}

/** The first refusal to show for the answer conditions, or null. */
export function signupAnswerConditionRefusal(shifts: SignupShift[], answers: Record<string, unknown> | undefined): string | null {
  const [problem] = signupAnswerConditionProblems(shifts, answers)
  return problem ? answerConditionRefusal(problem.questionLabel, problem.condition.answers) : null
}

export type MyRegistration = {
  shiftId: string
  token: string
  label: string
  roleName: string
  startTime: string
  endTime: string
  /** The registration's status (active, requested, waiting, offered): the withdrawal words depend on it. */
  status: string
  /** False once the volunteer can't cancel it online any more (#946): started, or past the event's deadline. */
  cancellable: boolean
}

export type SignupForm = {
  firstName: string
  lastName: string
  email: string
  phone: string
  birthDate: string
  comment: string
  consent: boolean
}

/** Privacy policy section linked under the sign-up consent (#706): the volunteers' rights,
 *  followed by the retention section. The id lives in src/app/legal/privacy/page.tsx. */
/** The privacy link of the volunteer's consent on the hosted service: the rights section. */
export const CONSENT_PRIVACY_HREF = "/legal/privacy#droits"

/** The same link on this instance (#760: the operator page outside the hosted service). Server only. */
export function consentPrivacyHref(): string {
  return isHostedService() ? CONSENT_PRIVACY_HREF : INSTANCE_OPERATOR_PATH
}

export const EMPTY_SIGNUP_FORM: SignupForm = {
  firstName: "", lastName: "", email: "", phone: "", birthDate: "", comment: "", consent: false,
}

/** Can this shift be added to the selection (not closed/cancelled/over, full only with a waitlist, not already mine)? */
export function isShiftSelectable(shift: SignupShift | undefined, myShiftIds: Set<string>): boolean {
  if (!shift) return false
  if (shift.status === "closed" || shift.status === "cancelled" || shift.status === "ended") return false
  if (shift.status === "full" && !shift.waitlistEnabled) return false
  return !myShiftIds.has(shift.id)
}

/**
 * A volunteer in session (#1596) has their held shifts in the selection, where they can never be
 * removed: split it into the shifts being added, which the recap lists as new choices, and the
 * shifts already held, which only feed its workload and overlap notices.
 */
export function splitSessionSelection<S extends { id: string }>(shifts: S[], selected: ReadonlySet<string>, held: ReadonlySet<string>): { added: S[]; held: S[] } {
  return {
    added: shifts.filter((s) => selected.has(s.id) && !held.has(s.id)),
    held: shifts.filter((s) => held.has(s.id)),
  }
}

/** Shifts that clash with something already selected or registered, so they can't be picked too (#986: a cumulable role never clashes). */
export function conflictingShiftIds<S extends SignupShift>(shifts: S[], selected: Set<string>, myShiftIds: Set<string>, eventOverlapsAllowed = false): Set<string> {
  if (eventOverlapsAllowed) return new Set()
  const taken = shifts.filter((s) => selected.has(s.id) || myShiftIds.has(s.id))
  return new Set(
    shifts
      .filter((s) => !selected.has(s.id) && !myShiftIds.has(s.id))
      .filter((candidate) => taken.some((ref) => shiftsClash(candidate, ref)))
      .map((s) => s.id),
  )
}

/** The first selected or held shift the picked one overlaps, named for the status announcement (#1467). */
export function overlappingTakenLabel(
  shift: SignupShift | undefined,
  taken: { id: string; label: string; date: string; startTime: string; endTime: string }[],
): string | null {
  if (!shift) return null
  return taken.find((s) => s.id !== shift.id && shiftsOverlap(shift, s))?.label ?? null
}

/** Whether at least one shift can still be signed up for (open, or full with a waitlist; never one that is over). */
export function hasAvailableShift(shifts: SignupShift[]): boolean {
  return shifts.some(
    (s) => (s.status !== "full" && s.status !== "closed" && s.status !== "cancelled" && s.status !== "ended") || (s.status === "full" && s.waitlistEnabled),
  )
}

/** What the page says when no shift can be taken: over, or full (#866: a published event that is over). */
export function noAvailableShiftText(shifts: SignupShift[], ofTheseRoles: boolean): string {
  const ended = shifts.length > 0 && shifts.every((s) => s.status === "ended")
  if (ofTheseRoles) return ended ? "Tous les créneaux de ces postes sont terminés." : "Tous les créneaux de ces postes sont complets."
  return ended ? "Tous les créneaux sont terminés." : "Tous les créneaux sont complets."
}

/** Shifts grouped by calendar day (YYYY-MM-DD), in their original order. */
export function shiftsByDay<S extends { date: string }>(shifts: S[]): Record<string, S[]> {
  return shifts.reduce<Record<string, S[]>>((acc, shift) => {
    const day = new Date(shift.date).toISOString().split("T")[0]
    ;(acc[day] ??= []).push(shift)
    return acc
  }, {})
}

/** First blocking problem with the form, or null. Mirrors the server's own checks (courtesy only). */
export function validateSignup(input: {
  form: SignupForm
  charterAccepted: boolean
  /** An organisation may ask for no convention at all (#1468); absent = asked (older payloads). */
  volunteerConventionEnabled?: boolean
  requirePhone: boolean
  ageGatedShifts: SignupShift[]
  /** The event protects minors (#1171, lot 2): the birth date is required. */
  minorsProtected?: boolean
  /** The selected shifts, whose answer condition is checked here too (#962). */
  reservedAnswerShifts?: SignupShift[]
  /** The answers being typed, and the volunteer's stored answers (#962). */
  answers?: Record<string, unknown>
}): string | null {
  const { form } = input
  if (isVolunteerConventionAsked(input.volunteerConventionEnabled) && !input.charterAccepted) {
    return "Accepte la convention des bénévoles."
  }
  if (!form.consent) return "Coche la case d'accord sur tes données pour t'inscrire."
  if (!form.firstName || !form.lastName || !form.email) return "Prénom, nom et email sont obligatoires."
  // `required` already blocks an empty field; this catches a whitespace-only one.
  if (input.requirePhone && !form.phone.trim()) return "Le téléphone est obligatoire pour cet événement."
  // #1047: a phone saved before the limit may come back pre-filled, longer than the field allows.
  const tooLong = tooLongSignupField(form)
  if (tooLong) return tooLong.message
  if (input.minorsProtected && !form.birthDate) return "Date de naissance requise : cet événement protège les moins de 18 ans (pauses et charge)."
  if (input.ageGatedShifts.length > 0) {
    if (!form.birthDate) return "Date de naissance requise pour au moins un des créneaux sélectionnés."
    const tooYoungFor = shiftsTooYoungFor(form.birthDate, input.ageGatedShifts)
    if (tooYoungFor.length > 0) {
      return minimumAgeText(tooYoungFor)
    }
  }
  return signupAnswerConditionRefusal(input.reservedAnswerShifts ?? [], input.answers)
}

type ApiRegistration = {
  editToken: string
  status: string
  selfCancel?: { allowed: boolean }
  shift: { id: string; label: string; roleName?: string; startTime: string; endTime: string }
}

/** "My registrations" from GET /api/public/registrations/[token]. */
export function toMyRegistrations(registrations: ApiRegistration[]): MyRegistration[] {
  return registrations.map((r) => ({
    shiftId: r.shift.id,
    token: r.editToken,
    label: r.shift.label,
    roleName: r.shift.roleName ?? "",
    startTime: r.shift.startTime,
    endTime: r.shift.endTime,
    status: r.status,
    cancellable: r.selfCancel?.allowed !== false,
  }))
}

type Contact = { firstName?: string; lastName?: string; email?: string | null; phone?: string | null }

/**
 * Fills the form's contact fields from a known source. `prefer: "source"` overwrites what's
 * typed (restoring a session from the volunteer's own link), `prefer: "form"` only fills empty
 * fields (a member invite pre-fill must not erase what the visitor already typed).
 */
export function prefillContact(form: SignupForm, source: Contact, prefer: "source" | "form"): SignupForm {
  const pick = (current: string, incoming: string | null | undefined) =>
    prefer === "source" ? (incoming || current) : (current || incoming || "")
  return {
    ...form,
    firstName: pick(form.firstName, source.firstName),
    lastName: pick(form.lastName, source.lastName),
    email: pick(form.email, source.email),
    phone: pick(form.phone, source.phone),
  }
}

/**
 * A shift proposed to this visitor by an organizer's email (« Je prends ce créneau », #869):
 * offer: free, one click selects it; waitlist: full, its waitlist is open; selected: already in
 * the selection; held: already registered; unavailable: closed, cancelled, full without waitlist,
 * reserved to others, out of the registration window, or unknown. The usual sign-up then applies.
 */
export type ProposedShiftState = "offer" | "waitlist" | "selected" | "selected_waitlist" | "held" | "unavailable"

export function proposedShiftState(
  shift: SignupShift | undefined,
  ctx: { myShiftIds: Set<string>; selected: Set<string>; reservedIds: Set<string>; accepting: boolean },
): ProposedShiftState {
  if (!shift) return "unavailable"
  if (ctx.myShiftIds.has(shift.id)) return "held"
  if (ctx.selected.has(shift.id)) return shift.status === "full" ? "selected_waitlist" : "selected"
  if (!ctx.accepting || ctx.reservedIds.has(shift.id) || !isShiftSelectable(shift, ctx.myShiftIds)) return "unavailable"
  return shift.status === "full" ? "waitlist" : "offer"
}

/** What the banner says for that state; `name` is the spoken shift (« Bar, samedi 4 juillet, de 10 h à 12 h »). */
export function proposedShiftText(state: ProposedShiftState, name: string): string {
  switch (state) {
    case "offer": return `On te propose ce créneau : ${name}.`
    case "waitlist": return `Plus de place libre sur ce créneau : ${name}. Tu peux rejoindre sa liste d'attente.`
    case "selected": return `Créneau choisi : ${name}. Continue pour confirmer ton inscription.`
    case "selected_waitlist": return `Liste d'attente choisie : ${name}. Continue pour confirmer ton inscription sur la liste d'attente.`
    case "held": return `Tu es déjà inscrit·e sur ce créneau : ${name}.`
    case "unavailable": return "Le créneau proposé n'est plus disponible. D'autres créneaux sont peut-être encore ouverts ci-dessous."
  }
}

/** The hint under the birth date field: the shifts with a minimum age, and the minors' protection. */
export function birthDateHint(ageGated: { label: string; minAge: number | null }[], minorsProtected: boolean): string {
  const shifts = ageGated.map((s) => `${s.label} (${s.minAge} ans min.)`).join(", ")
  if (shifts && minorsProtected) return `Requise : ${shifts} ; cet événement protège aussi les moins de 18 ans (pauses et charge).`
  if (minorsProtected) return "Requise : cet événement protège les moins de 18 ans (pauses et charge)."
  return `Requis : ${shifts}`
}

/**
 * The token the device remembers as this event's session, after one registration was withdrawn.
 * The session is one registration's token: when that very registration goes, its token is dead
 * (the server answers 404 to it), so the session moves to a registration still held, or ends when
 * none is left. Withdrawing another registration changes nothing.
 */
export function sessionTokenAfterWithdrawal(current: string | null, withdrawn: string, remaining: { token: string }[]): string | null {
  if (!current) return null
  if (current !== withdrawn) return current
  return remaining.find((r) => r.token !== withdrawn)?.token ?? null
}

/**
 * The birth date a sign-up sends: only while the form asks for it (a selected shift with a minimum
 * age, or an event that protects minors). A date typed for a shift then unselected stays in the
 * form's state, but is not sent: the recap says which data is recorded, and that field is not shown.
 */
export function birthDateToSend(asked: boolean, typed: string): string {
  return asked ? typed : ""
}

/** The sign-up text fields whose refusal is said on the field itself (aria-invalid). */
export type SignupTextField = "firstName" | "lastName" | "email" | "phone"

/** The refused fields with one more or one fewer; a new set, the given one is left as it is. */
export function withSignupFieldFlag(current: ReadonlySet<SignupTextField>, field: SignupTextField, on: boolean): ReadonlySet<SignupTextField> {
  const next = new Set(current)
  if (on) next.add(field)
  else next.delete(field)
  return next
}

/** What the browser found wrong with a control at a refused send (a subset of ValidityState). */
export type NativeValidity = { valueMissing?: boolean; typeMismatch?: boolean }

const MISSING_FIELD: Record<string, string> = {
  "reg-firstname": "Indique ton prénom.",
  "reg-lastname": "Indique ton nom.",
  "reg-email": "Indique ton adresse email.",
  "reg-phone": "Indique ton numéro de téléphone.",
  "reg-birthdate": "Indique ta date de naissance.",
  "reg-visibility-name": ROSTER_CHOICE_MISSING,
}

/** A field's label as a name to quote: without the required mark or the « (facultatif) » note. */
export function fieldLabelName(text: string): string {
  return text.replace(/\*/g, "").replace(/\(facultatif[^)]*\)/gi, "").replace(/\s+/g, " ").trim()
}

/**
 * The sentence shown under a field the browser refused (#1719). The browser's own bubble is in
 * the browser's language and does not name the field: a screen reader heard « Fill out this
 * field », or nothing. This one is in the page's language, tied to the field, and says what to do.
 */
export function nativeInvalidMessage(control: { id: string; type?: string; label: string; validity: NativeValidity }): string {
  const name = fieldLabelName(control.label)
  if (control.validity.valueMissing) return MISSING_FIELD[control.id] ?? (name ? `Remplis le champ « ${name} ».` : "Remplis ce champ.")
  if (control.validity.typeMismatch && control.type === "email") return "L'adresse email n'est pas valide (exemple : nom@domaine.ch)."
  return name ? `Le champ « ${name} » n'est pas valide.` : "Ce champ n'est pas valide."
}
