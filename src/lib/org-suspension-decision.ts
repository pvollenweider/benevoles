// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** What a super admin's change of an organisation's state does, or why it is refused. On the server only. */
import { frenchAnswers } from "@/i18n/answers"
import { SUSPENSION_REASON_MAX, SUSPENSION_REASON_MIN, type OrgState } from "./org-suspension"

const say = frenchAnswers("operatorAnswers")

export type SuspensionRequest = { active?: boolean; suspended?: boolean; suspensionReason?: string }

export type SuspensionUpdate = { active?: boolean; suspendedAt?: Date | null; suspensionReason?: string | null }

export type SuspensionDecision =
  | { ok: true; update: SuspensionUpdate; event: "suspended" | "suspension_lifted" | null; cancelQueuedEmails: boolean }
  | { ok: false; status: 400 | 409; error: string }

/**
 * What a super admin's PATCH does to the state. `active` and `suspended` are never accepted
 * together: one action at a time, each with its own confirmation.
 */
export function decideSuspension(current: OrgState, req: SuspensionRequest, now: Date = new Date()): SuspensionDecision {
  if (req.suspended !== undefined && req.active !== undefined) {
    return { ok: false, status: 400, error: say("suspension.oneAction") }
  }
  const suspended = !!current.suspendedAt

  if (req.suspended === true) {
    if (suspended) return { ok: false, status: 409, error: say("suspension.already") }
    const reason = (req.suspensionReason ?? "").trim()
    if (reason.length < SUSPENSION_REASON_MIN || reason.length > SUSPENSION_REASON_MAX) {
      return { ok: false, status: 400, error: say("suspension.reason", { min: String(SUSPENSION_REASON_MIN), max: String(SUSPENSION_REASON_MAX) }) }
    }
    return { ok: true, update: { active: false, suspendedAt: now, suspensionReason: reason }, event: "suspended", cancelQueuedEmails: true }
  }

  if (req.suspended === false) {
    if (!suspended) return { ok: false, status: 409, error: say("suspension.none") }
    // Lifting the suspension does not reactivate: the organisation stays deactivated until the
    // super admin reactivates it, as a separate, deliberate step.
    return { ok: true, update: { suspendedAt: null, suspensionReason: null }, event: "suspension_lifted", cancelQueuedEmails: false }
  }

  if (req.active === true && suspended) {
    return { ok: false, status: 409, error: say("suspension.liftFirst") }
  }
  if (req.active !== undefined) {
    return { ok: true, update: { active: req.active }, event: null, cancelQueuedEmails: req.active === false }
  }
  return { ok: true, update: {}, event: null, cancelQueuedEmails: false }
}
