// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** Whether an event may start using sectors, or stop: decided on the server, under the event's row lock. */
import { frenchAnswers } from "@/i18n/answers"
import { eventKindOf } from "./event-kind"
import { sectorsAdopted, type SectorsEventState } from "./sectors"

const say = frenchAnswers("planningAnswers")

export type SectorsDecision = { ok: true; change: boolean } | { ok: false; status: 403 | 409; error: string }

/**
 * Turning the option on or off, read under the event's row lock. On needs the organisation to be
 * available (a new adoption), unless already on; off is refused once a sector was saved. Asking for
 * the current value again changes nothing.
 */
export function sectorsSwitchDecision(event: SectorsEventState, enabled: boolean, canAdopt: boolean): SectorsDecision {
  if (enabled === event.sectorsEnabled) return { ok: true, change: false }
  if (!enabled) return sectorsAdopted(event) ? { ok: false, status: 409, error: say("sector.locked") } : { ok: true, change: true }
  if (sectorsAdopted(event)) return { ok: true, change: true }
  return canAdopt ? { ok: true, change: true } : { ok: false, status: 403, error: say("sector.closed") }
}

/**
 * Saving a sector, read under the event's row lock. An event that adopted sectors keeps full use
 * (BE06). Otherwise this is the first sector: the option must be on and the organisation available;
 * the caller then sets `sectorsAdoptedAt` in the same transaction (`adopt: true`).
 */
export function firstSectorDecision(event: SectorsEventState, canAdopt: boolean): { ok: true; adopt: boolean } | { ok: false; status: 403 | 409; error: string } {
  if (sectorsAdopted(event)) return { ok: true, adopt: false }
  if (!event.sectorsEnabled) return { ok: false, status: 409, error: frenchAnswers("planningAnswers", eventKindOf(event.kind))("sector.notEnabled") }
  if (!canAdopt) return { ok: false, status: 403, error: say("sector.closed") }
  return { ok: true, adopt: true }
}
