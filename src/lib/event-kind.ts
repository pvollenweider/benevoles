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
