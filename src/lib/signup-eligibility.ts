// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Checks the public sign-up runs before its locked transaction, each one returning the refusal to
 * answer with, or null when the sign-up may go on. They read nothing themselves: the route loads
 * the rows and passes them in. The authoritative capacity and overlap checks run again under lock
 * in the route (#264, #285); these give the friendly early answer.
 */

import { refusedAnswerMessages, type AnswerCheck } from "./event-questions"
import { normalizeEmail } from "./email-address"
import { acceptsRegistrations, notOpenYetMessage, refusalMessage, registrationState, type RegistrationWindow } from "./registration-window"
import { memberMayTake, reservationRefusal } from "./role-reservation"
import type { SignupRefusalReason } from "./signup-refusal"
import { orgTimeZone } from "./time-zone"
import { endedShift } from "./shift-ended"
import { minimumAgeText, shiftsTooYoungFor } from "./utils"
import { shiftsClash, type OverlapShift } from "./shift-overlap"

/** The HTTP answer to a refused sign-up: its status and JSON body. */
export type SignupRefusal = { status: number; body: { error: string; refusal?: SignupRefusalReason } & Record<string, unknown> }

/**
 * Registration window (#463): the page may have been opened before registrations closed. The
 * event was loaded as published; what's left to check is the window.
 */
export function registrationWindowRefusal(
  event: Omit<RegistrationWindow, "publicStatus"> & { organization: { timeZone?: string | null } },
): SignupRefusal | null {
  const signupWindow = { ...event, publicStatus: "published" }
  if (acceptsRegistrations(signupWindow)) return null
  const state = registrationState(signupWindow)
  const timeZone = orgTimeZone(event.organization)
  return {
    status: 409,
    body: {
      error: refusalMessage(state, timeZone),
      ...(state.open ? {} : { refusal: { code: "window", reason: state.reason, opensAt: state.reason === "not_yet" ? state.opensAt!.toISOString() : null, timeZone } }),
    },
  }
}

/** Authoritative check: the form marks the field required too, but only as a courtesy. */
export function requiredPhoneRefusal(requirePhone: boolean, phone: string | undefined): SignupRefusal | null {
  if (requirePhone && !phone?.trim()) {
    return { status: 400, body: { error: "Le téléphone est obligatoire pour cet événement.", refusal: { code: "phone" } } }
  }
  return null
}

/** Early, unlocked capacity check: a full shift without a waitlist is refused, one with a waitlist goes on. */
export function fullShiftRefusal(
  shifts: { id: string; label: string; capacity: number; waitlistEnabled: boolean; registrations: unknown[] }[],
): SignupRefusal | null {
  for (const shift of shifts) {
    if (shift.registrations.length >= shift.capacity && !shift.waitlistEnabled) {
      return fullShift(shift.id, shift.label)
    }
  }
  return null
}

export function fullShift(shiftId: string, label: string): SignupRefusal {
  return { status: 409, body: { error: `Le créneau "${label}" est complet. Recharge la page.`, fullShiftId: shiftId, refusal: { code: "shiftFull", shift: label } } }
}

/** The rolling window (#1922) holds this shift back until `opensOn`. */
export function notOpenYetRefusal(label: string, opensOn: string): SignupRefusal {
  return { status: 409, body: { error: notOpenYetMessage(label, opensOn), refusal: { code: "shiftNotOpenYet", shift: label, opensOn } } }
}

/** Two of the asked shifts overlap each other, neither of a cumulable role (#986). */
export function selectionOverlapRefusal(shifts: (OverlapShift & { label: string })[], eventOverlapsAllowed = false): SignupRefusal | null {
  for (let i = 0; i < shifts.length; i++) {
    for (let j = i + 1; j < shifts.length; j++) {
      if (shiftsClash(shifts[i], shifts[j], eventOverlapsAllowed)) {
        return { status: 400, body: { error: `Les créneaux "${shifts[i].label}" et "${shifts[j].label}" se chevauchent.`, refusal: { code: "overlap", first: shifts[i].label, second: shifts[j].label } } }
      }
    }
  }
  return null
}

/** A registration's shift as the overlap checks read it. */
type ExistingShift = OverlapShift & { label: string; roleName?: string; assignedOnly?: boolean | null }

/**
 * The first of the volunteer's registrations that clashes with one of the asked shifts (#986: a
 * cumulable role may overlap). The label is null for a shift of a role assigned by the
 * organisation only (#1145), its own flag or its role in `hiddenRoles` (`assignedOnlyRoles` of the
 * event): nothing proves the submitter is that volunteer, the answer never names it.
 */
export function findOverlap(
  existing: { shift: ExistingShift }[],
  shifts: OverlapShift[],
  hiddenRoles: Set<string> = new Set(),
  eventOverlapsAllowed = false,
): { label: string | null } | null {
  for (const reg of existing) {
    for (const shift of shifts) {
      if (shiftsClash(reg.shift, shift, eventOverlapsAllowed)) {
        const hidden = !!reg.shift.assignedOnly || (reg.shift.roleName !== undefined && hiddenRoles.has(reg.shift.roleName))
        return { label: hidden ? null : reg.shift.label }
      }
    }
  }
  return null
}

export function overlapWithExisting(label: string | null): SignupRefusal {
  return { status: 409, body: { error: label === null ? "Ce créneau chevauche une inscription existante." : `Ce créneau chevauche une inscription existante (${label}).`, refusal: { code: "overlapHeld", shift: label } } }
}

/** Overlap with one of the volunteer's live registrations of the event. */
export function existingOverlapRefusal(
  existing: { shift: ExistingShift }[],
  shifts: OverlapShift[],
  hiddenRoles: Set<string> = new Set(),
  eventOverlapsAllowed = false,
): SignupRefusal | null {
  const clash = findOverlap(existing, shifts, hiddenRoles, eventOverlapsAllowed)
  return clash ? overlapWithExisting(clash.label) : null
}

type InviteMember = { volunteer: { email: string | null; tags: string[]; active: boolean } }

/**
 * Roles reserved to members with a tag (#470). The only proof of who signs up is a valid member
 * invitation of this event, for this very email, loaded only when a reserved role is asked; the
 * member's tags are read now, so a tag removed after the invitation was sent no longer opens the
 * role. `reserved` covers all the role's shifts, so a shift created without the tags can't open a
 * way around them.
 */
export async function reservedRoleRefusal(params: {
  shifts: { roleName: string }[]
  reserved: Map<string, string[]>
  /** Already normalized. */
  email: string
  loadInvite: () => Promise<InviteMember | null>
}): Promise<SignupRefusal | null> {
  const reservedAsked = [...new Set(params.shifts.map((s) => s.roleName))].filter((r) => params.reserved.has(r))
  if (reservedAsked.length === 0) return null
  const invite = await params.loadInvite()
  const proven = !!invite && invite.volunteer.active && normalizeEmail(invite.volunteer.email ?? "") === params.email
  for (const role of reservedAsked) {
    if (!proven || !memberMayTake(invite!.volunteer.tags, params.reserved.get(role)!)) {
      return { status: 403, body: { error: reservationRefusal(role, proven), reservedRole: role, refusal: { code: "reservedRole", role, invited: proven } } }
    }
  }
  return null
}

/** Custom questions (#483), checked here whatever the page did. */
export function answersRefusal(check: AnswerCheck): SignupRefusal | null {
  if (check.ok) return null
  return {
    status: 400,
    body: { error: check.errors.map((e) => e.message).join(" "), questionIds: check.errors.map((e) => e.questionId), questionErrors: refusedAnswerMessages(check.errors), refusal: { code: "answers", answers: check.errors.map((e) => ({ question: e.question, problem: e.problem })) } },
  }
}

const ages = (shifts: { label: string; minAge: number | null }[]) => shifts.map(({ label, minAge }) => ({ label, minAge }))

/**
 * Minimum age (#192), authoritative: the client-side check in EventPageClient.tsx is only a
 * courtesy. Never trust an age the client itself computed: birthDate is what's validated.
 */
export function minimumAgeRefusal(
  shifts: { label: string; minAge: number | null; date: Date | string }[],
  birthDate: string | undefined,
): SignupRefusal | null {
  const ageGated = shifts.filter((s) => s.minAge != null)
  if (ageGated.length === 0) return null
  if (!birthDate) {
    return { status: 400, body: { error: `Date de naissance requise pour : ${ageGated.map((s) => `${s.label} (${s.minAge} ans min.)`).join(", ")}.`, refusal: { code: "birthDate", shifts: ages(ageGated) } } }
  }
  const tooYoungFor = shiftsTooYoungFor(birthDate, ageGated)
  if (tooYoungFor.length > 0) {
    return { status: 403, body: { error: minimumAgeText(tooYoungFor), refusal: { code: "tooYoung", shifts: ages(tooYoungFor) } } }
  }
  return null
}

/**
 * A shift that is over (#866, then for every event): refused, even from a page left open since.
 * Its end instant in the organisation's time zone decides (src/lib/shift-ended.ts): a shift still
 * running can be taken. Checked again under the shift lock, on the shift as it is then.
 */
export function pastShiftRefusal(
  shifts: { date: Date | string; startTime: string; endTime: string; label: string }[],
  now: Date,
  timeZone: string,
): SignupRefusal | null {
  const ended = endedShift(shifts, now, timeZone)
  return ended ? { status: 409, body: { error: `Le créneau "${ended.label}" est terminé. Recharge la page.`, refusal: { code: "shiftEnded", shift: ended.label } } } : null
}

/**
 * A duplicate sign-up (#1047): one answer whatever the existing registration's status (active,
 * request, waitlist, offered place) and whether the link email went out, so the response doesn't
 * tell a stranger which state a known address is in. It never claims the email went out: the send
 * may be throttled or fail, and saying so would tell those cases apart again. `duplicate` lets the form explain it apart
 * from a full or overlapping shift.
 */
export const DUPLICATE_SIGNUP_MESSAGE =
  "Cette adresse a déjà une inscription ou une place en liste d'attente pour l'un de ces créneaux. " +
  "Si c'est la tienne, le lien pour gérer tes inscriptions est dans ton email de confirmation, et on essaie de te le renvoyer (trois fois par heure au plus). " +
  "Vérifie ta boîte de réception et les courriers indésirables."

export function duplicateSignupRefusal(): SignupRefusal {
  return { status: 409, body: { error: DUPLICATE_SIGNUP_MESSAGE, duplicate: true, refusal: { code: "duplicate" } } }
}

/**
 * The personal link or the invitation the sign-up came with no longer proves the address (#1138
 * follow-up): checked again under the member lock, it was replaced in the meantime (an organiser
 * corrected the address, which renews every link of the member). Nothing is saved; the volunteer
 * starts again from the newest link they received. Same answer for both kinds of link.
 */
export const STALE_LINK_MESSAGE =
  "Le lien avec lequel tu t'inscris ne fonctionne plus : il a été remplacé. Rien n'a été enregistré."

export function staleLinkRefusal(): SignupRefusal {
  return { status: 409, body: { error: STALE_LINK_MESSAGE, staleLink: true, refusal: { code: "staleLink" } } }
}

/**
 * Too many sign-ups at the same moment on the same shifts (AUTHZ-04): the locks could not be had in
 * time, the transaction rolled back, nothing was recorded. A clean answer to retry, never a 500.
 */
export const BUSY_SIGNUP_MESSAGE = "Plusieurs inscriptions sont en cours en même temps. Cette tentative n'a pas été enregistrée."

export function busySignupRefusal(): SignupRefusal {
  return { status: 409, body: { error: BUSY_SIGNUP_MESSAGE, busy: true, refusal: { code: "busy" } } }
}

const UNREADABLE_FIELD = {
  email: "L'adresse email n'est pas valide (exemple : nom@domaine.ch).",
  birthDate: "La date de naissance n'est pas valide. Vérifie l'année.",
  other: "Certaines informations sont invalides.",
}

/** The first field the server cannot read, named in the person's words, never the schema's. */
export function unreadableFieldRefusal(paths: readonly PropertyKey[][]): SignupRefusal {
  const field = (["email", "birthDate"] as const).find((f) => paths.some((p) => p[0] === f)) ?? "other"
  return { status: 400, body: { error: UNREADABLE_FIELD[field], refusal: { code: "invalid", field } } }
}
