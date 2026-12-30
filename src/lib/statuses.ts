// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Closed sets of values stored as strings (#321). The database enforces the same lists with
 * CHECK constraints (migration 20260929200000_status_check_constraints, widened by later ones); a unit test keeps the
 * two in sync. Adding a value means updating both, in a migration that stays compatible with
 * the previous code (CONTRIBUTING, expand/contract): widen the constraint first, use the new
 * value in a later release.
 *
 * CHECK constraints rather than Postgres enum types: converting a column's type would break the
 * previous code during a rolling update, and a constraint can be widened without rewriting it.
 */

import { QUESTION_TYPES } from "./event-questions"
import { REMINDER_RULE_UNITS } from "./reminder-rules"

export const REGISTRATION_STATUSES = ["active", "waiting", "offered", "requested", "unconfirmed", "cancelled", "refused", "deleted"] as const
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number]

// « admin_draft » (#1146, lot C): created by publishing draft assignments (src/lib/draft-assignments.ts).
// « replacement_call » (#1927): taken by answering a replacement call (src/lib/replacement-take-server.ts).
export const REGISTRATION_SOURCES = ["public_form", "admin_manual", "admin_draft", "replacement_call"] as const
export type RegistrationSource = (typeof REGISTRATION_SOURCES)[number]

export const SHIFT_STATUSES = ["open", "full", "closed", "cancelled"] as const
export type ShiftStatus = (typeof SHIFT_STATUSES)[number]

export const EVENT_PUBLIC_STATUSES = ["draft", "published", "archived"] as const
export type EventPublicStatus = (typeof EVENT_PUBLIC_STATUSES)[number]

/**
 * Owner (« admin »), organiser (#469), platform super admin, and the front-desk role (#1142,
 * FRONT_DESK_ROLE in src/lib/permissions.ts). The last one is a stored role that is NOT an admin
 * level and never joins ORG_ROLES: it only carries a per-event grant. The CHECK constraint on
 * AdminUser.role accepts exactly these values (migration 20261118120000_front_desk_role).
 */
export const ADMIN_ROLES = ["admin", "organizer", "super_admin", "front_desk"] as const
export type AdminRole = (typeof ADMIN_ROLES)[number]

export const OUTBOX_STATUSES = ["pending", "sending", "sent", "failed", "cancelled"] as const
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number]

// Scheduled messages (#1019), see src/lib/scheduled-message.ts.
export const SCHEDULED_MESSAGE_STATUSES = ["scheduled", "sending", "sent", "cancelled", "skipped"] as const

// Draft assignments (#1146, lot C), see src/lib/draft-assignments.ts.
export const DRAFT_ASSIGNMENT_STATUSES = ["draft", "published", "discarded"] as const
export type DraftAssignmentStatus = (typeof DRAFT_ASSIGNMENT_STATUSES)[number]
export const DRAFT_ASSIGNMENT_SOURCES = ["manual", "proposal"] as const
export type DraftAssignmentSource = (typeof DRAFT_ASSIGNMENT_SOURCES)[number]

// Generated assignment proposals (#1172), see src/lib/proposal-runs-server.ts.
export const PROPOSAL_RUN_STATUSES = ["queued", "running", "finished", "interrupted", "failed"] as const
export type ProposalRunStatus = (typeof PROPOSAL_RUN_STATUSES)[number]
export const PROPOSAL_STOP_REASONS = ["budget", "iterations", "deadline", "cancelled", "lease_expired", "error", "no_other", "queue_expired"] as const
export type ProposalStopReason = (typeof PROPOSAL_STOP_REASONS)[number]
export const PROPOSAL_OUTCOMES = ["complete", "incomplete", "proven_impossible"] as const
export type ProposalOutcomeValue = (typeof PROPOSAL_OUTCOMES)[number]

export const EVENT_LOG_ACTOR_TYPES = ["admin", "volunteer", "system"] as const
export const ORG_LOG_ACTOR_TYPES = ["admin", "system", "volunteer"] as const

// Custom per-event reminders (#1139): "hours" | "days", and the durable occurrence state.
// "failed" is a final delivery failure; the hourly run never reopens it automatically.
export const REMINDER_OCCURRENCE_STATUSES = ["pending", "queued", "sent", "cancelled", "failed"] as const

/** Table.column → allowed values, as enforced by the CHECK constraints. */
/** How an organisation calls the people who sign up (#1919): src/lib/registrant-word.ts. */
export const REGISTRANT_WORDS = ["benevole", "membre"] as const
export type RegistrantWord = (typeof REGISTRANT_WORDS)[number]

/** What an event is (#2049): src/lib/event-kind.ts. */
export const EVENT_KINDS = ["benevolat", "activite"] as const
export type EventKind = (typeof EVENT_KINDS)[number]

/** Reminders of series dates (#1933), src/lib/series-reminders.ts. */
export const SERIES_REMINDER_MODES = ["none", "eve", "monthly"] as const
/** Handover of a series (#1923, lot 5d), src/lib/series-handover.ts. */
export const SERIES_HANDOVER_STATUSES = ["open", "approval", "applied", "withdrawn", "refused", "expired", "impossible"] as const

export const CHECKED_COLUMNS = {
  "Organization.registrantWord": REGISTRANT_WORDS,
  "Organization.eventKindDefault": EVENT_KINDS,
  "Event.kind": EVENT_KINDS,
  "Registration.status": REGISTRATION_STATUSES,
  "Registration.source": REGISTRATION_SOURCES,
  "Shift.status": SHIFT_STATUSES,
  "Event.publicStatus": EVENT_PUBLIC_STATUSES,
  "AdminUser.role": ADMIN_ROLES,
  "NotificationOutbox.status": OUTBOX_STATUSES,
  "EventLog.actorType": EVENT_LOG_ACTOR_TYPES,
  "OrgLog.actorType": ORG_LOG_ACTOR_TYPES,
  // Question types (#483), widened for « Nombre » (#1015).
  "EventQuestion.type": QUESTION_TYPES,
  "ScheduledMessage.status": SCHEDULED_MESSAGE_STATUSES,
  "DraftAssignment.status": DRAFT_ASSIGNMENT_STATUSES,
  "DraftAssignment.source": DRAFT_ASSIGNMENT_SOURCES,
  "ProposalRun.status": PROPOSAL_RUN_STATUSES,
  "ProposalRun.stopReason": PROPOSAL_STOP_REASONS,
  "ProposalRun.outcome": PROPOSAL_OUTCOMES,
  "EventReminderRule.unit": REMINDER_RULE_UNITS,
  "ReminderOccurrence.status": REMINDER_OCCURRENCE_STATUSES,
  "Event.seriesReminderDefault": SERIES_REMINDER_MODES,
  "SeriesHandover.status": SERIES_HANDOVER_STATUSES,
} as const
