// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Everything in the schema that points to a member (Volunteer), and what each member operation
 * does with it: merge (#600, src/lib/member-merge.ts), permanent deletion (#667,
 * src/lib/member-deletion-transaction.ts) and erasure of personal data (#516,
 * src/lib/member-erasure.ts). One inventory shared by the three, re-derived from
 * prisma/schema.prisma by the schema guard tests (member-merge-schema-guard, member-deletion-schema-guard,
 * member-erasure-schema-guard): a new model referencing Volunteer, or a new column on Volunteer or
 * Registration, fails them until it's classified here for every operation.
 *
 * Pure data, no Prisma import (see CLAUDE.md: src/lib modules may be reached by client components).
 */

/** What a merge does with the absorbed record's rows. */
export type MergeHandling = "reassign" | "drop" | "out_of_scope"
/** How a permanent deletion of the Volunteer row treats them (database level). */
export type DeletionHandling = "cascade" | "blocks" | "no_fk"
/** What an erasure does with them: delete the rows, scrub their personal columns, or keep them. */
export type ErasureHandling = "delete" | "scrub" | "keep"

export interface VolunteerRelation {
  merge: MergeHandling
  deletion: DeletionHandling
  erasure: ErasureHandling
  why: string
}

/** Models with a `Volunteer` relation or a `volunteerId` column. */
export const VOLUNTEER_RELATIONS: Record<string, VolunteerRelation> = {
  Registration: {
    merge: "reassign",
    deletion: "blocks",
    erasure: "scrub",
    why: "history of the events: kept without identity on erasure (comment, phone cleared, token regenerated) so counts, hours and history stay right",
  },
  SignupConfirmation: {
    merge: "drop",
    deletion: "cascade",
    erasure: "delete",
    why: "a public sign-up waiting for its email confirmation (#1253): name, address, phone, token hash. A merge is not that person's confirmation, so the absorbed record's pending requests go; erased with the person's data",
  },
  RegistrationSeries: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "a sign-up to every date of a slot (#1921): the person's intention. A merge keeps it for the kept record (same person); erased with the person's data, its produced registrations stay as ordinary rows",
  },
  MemberInvite: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "a personal link, and the « not available » answer (#558) is the person's own",
  },
  ShiftDecline: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "the person's own « Je ne peux pas » answer for one shift (#1303): on a merge the answers of both records are united, dropping any on a shift the kept record already holds live; erased with the person's data",
  },
  QuestionAnswer: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "free answers given by the person",
  },
  SeriesHandover: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "a handover of a series (#1923, lot 5d), on either side: on a merge both sides follow the kept record and a live one between the two records ends; erased with the person's data, with the proposals addressed to their address",
  },
  VolunteerAbsence: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "the person's declared absence from the organisation (#1923): dates only, no reason; moved to the kept record (same person), erased with the person's data",
  },
  TeamNote: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "a note the person left for the next teams of a poste (#1928): free text; moved to the kept record (same person), erased with the person's data",
  },
  ReplacementPoolMember: {
    merge: "drop",
    deletion: "cascade",
    erasure: "delete",
    why: "the person's agreement to be written to when a place frees up on an event (#1927): a merge is not their consent, so the absorbed record's goes, and the kept record's own stays only while its address doesn't change (an organiser correcting the address drops it too, src/lib/member-address-revocation.ts); erased with the person's data",
  },
  EventVolunteerLimit: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "the person's own workload limits on an event (#1171): moved to the kept record, the stricter value of each field kept where both had a row; erased with the person's data",
  },
  AvailabilityRequest: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "the person's dated availability on an event (#1146), with its days and ranges: moved to the kept record; where both records answered on the same event, the kept record's answers stay and are flagged for review when they differ, never united into more availability (src/lib/event-availability.ts); erased with the person's data",
  },
  DraftAssignment: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "an organiser's draft assignment of the person (#1146, lot C), pending or kept as provenance once published or discarded: moved to the kept record and marked « à revoir », a pending draft on a shift the kept record already has one on is discarded; erased with the person's data (the registrations it became stay, scrubbed like any other)",
  },
  EventVolunteerTarget: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "the organiser's hour target of the person on an event (#1172), a wish for generated proposals, never a limit: moved to the kept record where it has none on that event, else the kept record's stays (never summed); erased with the person's data. The person's place in proposal runs (JSON) is scrubbed on erasure and merge (src/lib/proposal-runs-lifecycle.ts)",
  },
  RosterConsent: {
    merge: "drop",
    deletion: "cascade",
    erasure: "delete",
    why: "the person's own choice about the shift roster (#1068): a merge is not their consent, so the absorbed record's choices go, and so do the kept record's on the events where registrations move to it",
  },
  PushSubscription: {
    merge: "drop",
    deletion: "cascade",
    erasure: "delete",
    why: "a device of the person",
  },
  ReminderOccurrence: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "custom reminder send state of one person, event, local day and rule (#1139): ids and timing only, no personal content. Merged by key in the merge transaction: a sent occurrence wins over any other (a reminder already delivered is never sent again), a queued conflict keeps one row and cancels the superseded outbox row, and the other keys move with the registrations; deleted with the person's data. No age-based cleanup yet (see src/lib/retention.ts)",
  },
  DeliveryOutcome: {
    merge: "reassign",
    deletion: "cascade",
    erasure: "delete",
    why: "per-recipient SMTP outcome (#598), with a hash of the address",
  },
  DuplicateDismissal: {
    merge: "out_of_scope",
    deletion: "cascade",
    erasure: "delete",
    why: "pair-specific (#601): an erased record is never suggested again, so the dismissal is useless",
  },
  ShiftSwapRequest: {
    merge: "out_of_scope",
    deletion: "no_fk",
    erasure: "keep",
    why: "a swap request between two volunteers (#1174): ids and states only, no personal data. Tied to the registrations (deleted with them); a live request of a merged or erased member can no longer be applied (its registration or member no longer matches, src/lib/shift-swap-server.ts) and ends as impossible at its next step",
  },
  ErasureRecord: {
    merge: "out_of_scope",
    deletion: "no_fk",
    erasure: "keep",
    why: "the erasure register itself (#516): no personal data, must outlive the record to replay erasures after a restore",
  },
}

/**
 * References to a member without a foreign key: never reached by a cascade, each one handled
 * explicitly by the erasure (and noted for the merge, which only reports SectorLeader).
 */
export const VOLUNTEER_REFERENCES_WITHOUT_FK: Record<string, { erasure: ErasureHandling; why: string }> = {
  SectorLeader: { erasure: "delete", why: "matched by email (case-insensitive), not volunteerId: entries with the person's address are deleted" },
  NotificationOutbox: { erasure: "delete", why: "the sealed payload holds the recipient: rows addressed to or naming the person are deleted, except one being sent right now" },
  EventLog: { erasure: "keep", why: "actorId / entityId only, no personal data in `changes`: the actor resolves to « Bénévole effacé » at read time" },
  OrgLog: { erasure: "keep", why: "same as EventLog; the erasure itself is logged without saying who" },
}

/** Every column of Volunteer, and what an erasure writes there. "clear" = emptied or reset. */
export const VOLUNTEER_FIELDS_ON_ERASURE: Record<string, "clear" | "keep"> = {
  id: "keep",
  organizationId: "keep",
  firstName: "clear",
  lastName: "clear",
  email: "clear",
  phone: "clear",
  language: "clear",
  tags: "clear",
  active: "clear",
  notes: "clear",
  birthDate: "clear",
  availabilityPeriods: "clear",
  availabilityNote: "clear",
  orgLinkTokenHash: "clear",
  orgLinkTokenEnc: "clear",
  orgLinkTokenLegacy: "clear",
  orgLinkIssuedAt: "clear",
  mergedIntoId: "keep",
  mergedAt: "keep",
  erasedAt: "clear",
  createdAt: "keep",
  updatedAt: "keep",
}

/**
 * Every column of Registration, and what an erasure does with it. "regenerate" = a fresh token
 * nobody is ever sent, so every personal link of the person stops working.
 *
 * The convention acceptance proof (#569, hash of the text shown and date) is kept: it identifies a
 * text version, not a person, and once the registration no longer points to anyone it says only
 * "this anonymous registration accepted that version" — the same as the registration's own date.
 * Both columns are null for a registration made while the organisation asked for no convention
 * (#1468), so the exported acceptance date is empty there.
 */
export const REGISTRATION_FIELDS_ON_ERASURE: Record<string, "clear" | "keep" | "regenerate"> = {
  id: "keep",
  eventId: "keep",
  shiftId: "keep",
  volunteerId: "keep",
  status: "keep",
  source: "keep",
  comment: "clear",
  phone: "clear",
  editTokenLegacy: "regenerate",
  editTokenHash: "regenerate",
  editTokenEnc: "regenerate",
  reminderJ2Sent: "keep",
  reminderJ1Sent: "keep",
  reminderDdSent: "keep",
  waitingPosition: "keep",
  waitingOfferedAt: "keep",
  waitingExpiresAt: "keep",
  checkedInAt: "keep",
  // The recorded absence (#1141): a fact about an anonymous registration, like the check-in, that
  // the event summary still counts. `attendanceBy` is an admin account's id, not the volunteer's.
  attendanceStatus: "keep",
  attendanceAt: "keep",
  attendanceBy: "keep",
  // A place outside volunteering (#1929): without it, an erased employee's hours would join the
  // organisation's volunteer hours.
  outsideVolunteering: "keep",
  linkEmailedAt: "keep",
  charterAcceptedHash: "keep",
  charterAcceptedAt: "keep",
  // The share link per group it came through (#947): the club's link, not the person.
  groupLinkId: "keep",
  // The shift share link it came through (#1386): the shift's link, not the person.
  shiftShareLinkId: "keep",
  // The pending confirmation (#1253) is deleted on erasure; its provisional rows stay, scrubbed,
  // and the foreign key is set to null.
  signupConfirmationId: "keep",
  // The series it belongs to (#1921): deleted on erasure, the foreign key is set to null.
  seriesId: "keep",
  createdAt: "keep",
  updatedAt: "keep",
}

export const modelsWith = <K extends keyof VolunteerRelation>(key: K, value: VolunteerRelation[K]): string[] =>
  Object.entries(VOLUNTEER_RELATIONS).filter(([, r]) => r[key] === value).map(([name]) => name)
