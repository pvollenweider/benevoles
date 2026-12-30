// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { EventKind } from "./statuses"

/**
 * What an event is (#2049): « Bénévolat » (default) or « Activité », a course or a workshop, where
 * « bénévole », « poste » and « mission » do not fit. Set on the event (Event.kind); the
 * organisation gives the value a new event starts with (Organization.eventKindDefault).
 * Pure and client-safe.
 */
export type { EventKind }

/** The stored value, or the default for anything unknown or missing. */
export const eventKindOf = (value: string | null | undefined): EventKind => (value === "activite" ? "activite" : "benevolat")

/**
 * A setting that only volunteering has (#2049): the volunteer convention, « Je peux dépanner » and
 * replacement calls, tasks and notes between teams, workload limits, volunteer hours. An activity
 * keeps the stored value and does nothing with it, so it comes back with « Bénévolat ». Every
 * reader of such a setting goes through here: `src/__tests__/event-kind-hidden.test.ts`.
 */
export const volunteeringOnly = (event: { kind: string }, setting: boolean): boolean => !!setting && isVolunteering(event)

/** Whether the event is volunteering: for what it has with no setting to read (tasks, hours). */
export const isVolunteering = (event: { kind: string }): boolean => eventKindOf(event.kind) === "benevolat"
