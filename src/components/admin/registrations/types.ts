// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ShiftRef } from "@/lib/registrations-list"
import { spokenShift, spokenShiftName, type TimeTexts } from "@/lib/spoken-time"

export type Volunteer = {
  id: string; firstName: string; lastName: string; email: string | null; phone: string | null
  /** Optional general availability (#402), for manual placement. */
  availabilityPeriods?: string[]; availabilityNote?: string | null
  /** Birth date, for the minors' workload limits (#1171, lot 2); serialised by the page. */
  birthDate?: string | Date | null
}
export type Registration = {
  id: string; status: string; source: string; comment: string | null
  // Phone given on the public form for this registration; shown before the profile's.
  phone?: string | null
  /** The share link per group (#947) the sign-up came through, if any. */
  groupLinkId?: string | null
  createdAt: string; waitingPosition: number | null; volunteer: Volunteer; shift: ShiftRef
  /** A provisional place waiting for its email confirmation (#1253): the deadline its email gave. */
  confirmationDeadline?: string | null
  // True when this volunteer is already the (or a) sector leader of this shift's own role —
  // computed server-side from SectorLeader (role + email), see registrations/page.tsx.
  isLeader: boolean
  /** The rhythm of the live series this date belongs to (#1921), « chaque mardi »; null otherwise. */
  series?: string | null
  /** Lightweight check-in (#399): when the organizer marked this person present. */
  checkedInAt?: string | null
  /** "absent" when an organizer recorded that the person did not come (#1141); null otherwise. */
  attendanceStatus?: string | null
  /** A place held outside volunteering (#1929): out of the hours and of the certificate. */
  outsideVolunteering?: boolean
  /** Proof of acceptance of the volunteer convention (#569): null for an "admin_manual"
   * registration (no volunteer consent was given there), or when no convention was asked (#1468),
   * see src/lib/charter-hash.ts. */
  /** Proof of charter acceptance (#569), already worded by charterAcceptanceLabel; null for a
   * registration added by an organizer or made before the proof was stored. */
  charterAcceptance?: string | null
}

/** The fields of the manual addition form. `volunteerId` is the member chosen from the list (#914),
 * "" for a new person typed by hand. `shiftId` is the first shift, required. */
export type AddFormValues = { volunteerId: string; firstName: string; lastName: string; email: string; phone: string; shiftId: string; comment: string
  /** Birth date (#1171, lot 2), asked when the event protects minors; "" when not given. */
  birthDate?: string
  /** The shifts chosen after the first one (#918); "" for a line not chosen yet. */
  extraShiftIds: string[]
  /** The places added are held outside volunteering (#1929). */
  outsideVolunteering: boolean }

export const EMPTY_ADD_FORM: AddFormValues = { volunteerId: "", firstName: "", lastName: "", email: "", phone: "", shiftId: "", comment: "", extraShiftIds: [], outsideVolunteering: false }

/** « Bar, Soir »: commas, not the « · » screen readers read « point » (#582). */
export const shiftName = (r: Registration) => spokenShiftName(r.shift)
/** « Bar, Soir, samedi 4 juillet, de 10h à 12h »: tells apart two rows of the same person. */
export const shiftSpoken = (t: TimeTexts, r: Registration) => spokenShift(t, r.shift)
export const personName = (r: Registration) => `${r.volunteer.firstName} ${r.volunteer.lastName}`
