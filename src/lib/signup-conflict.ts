// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import type { EventKind } from "./event-kind"
import { shiftsClash, type OverlapShift } from "./shift-overlap"

/**
 * A public sign-up without proof of the address (AUTHZ-01) that its owner's own registrations stop:
 * already on the shift, an overlap with one of their shifts, their limit of shifts for a poste, or
 * the breaks and workload limits of their schedule or record. The form answers as for any sign-up
 * without proof; only the owner learns, by email, what was not recorded and why.
 */
export type SignupConflict =
  /** `shift` null when the race on the unique index found it, without a label at hand. */
  | { kind: "duplicate"; shift: string | null }
  | { kind: "overlap"; shift: string; held: string }
  | { kind: "role_limit"; roleName: string; max: number }
  | { kind: "workload" }

/** The first asked shift that clashes with a committed one of the volunteer, both named. */
export function overlapConflict(
  existing: { shift: OverlapShift & { label: string } }[],
  asked: (OverlapShift & { label: string })[],
  eventOverlapsAllowed = false,
): SignupConflict | null {
  for (const reg of existing) {
    for (const shift of asked) {
      if (shiftsClash(reg.shift, shift, eventOverlapsAllowed)) return { kind: "overlap", shift: shift.label, held: reg.shift.label }
    }
  }
  return null
}

/** Why the request was not recorded, as the email says it to the owner, in the words of the event's kind. */
export function signupConflictReason(c: SignupConflict, kind: EventKind): string {
  const say = frenchAnswers("volunteerAnswers", kind)
  switch (c.kind) {
    case "duplicate":
      return c.shift === null ? say("notRecorded.duplicateUnnamed") : say("notRecorded.duplicate", { shift: c.shift })
    case "overlap":
      return say("notRecorded.overlap", { shift: c.shift, held: c.held })
    case "role_limit":
      return say("notRecorded.roleLimit", { max: c.max, role: c.roleName })
    case "workload":
      return say("notRecorded.workload")
  }
}
