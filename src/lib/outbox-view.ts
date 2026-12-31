// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { ORG_INACTIVE_REASON } from "@/lib/outbox-org-cancel-reason"
import { ORG_PENDING_REASON } from "@/lib/outbox-org-pending-reason"
import type { NotificationPayload } from "./notifications/types"
import type { SmtpOutcome, SmtpReason } from "./notifications/smtp-outcome"
import { textForCode } from "./text-for-code"
import { MERGED_MEMBER_CANCEL_REASON } from "./outbox-merge-cancel-reason"
import { MEMBER_DELETED_CANCEL_REASON } from "./outbox-member-deleted-reason"
import { ACCOUNT_LINK_REVOKED_REASON, LEADER_LINK_REVOKED_REASON, AVAILABILITY_LINK_REVOKED_REASON, REPLACEMENT_CALL_OVER_REASON, REPLACEMENT_LINK_REVOKED_REASON, MEMBER_ADDRESS_CHANGED_REASON, PERSONAL_LINK_REVOKED_REASON } from "./outbox-address-changed-reason"

/** The texts of the emails' log (view `emailLog`), given by the page or, on the server, by email-log-answer.ts. */
export type EmailLogTexts = ReturnType<typeof useTranslations<"emailLog">>
type EmailLog = typeof import("../../messages/fr/communication/email-log.json")

/**
 * The email delivery page of an organization (#382): how an outbox row reads for an admin.
 * Pure; the loader decrypts the payload and passes only what's shown (recipient, kind, dates).
 */

/**
 * `NotificationOutbox.lastError` (#598): a compact, structured code — never the raw SMTP reply,
 * which can carry the recipient address and internal host names (see classifySmtpOutcome).
 * `encodeOutcomeReason` is what `deliverOutbox` stores; `outboxErrorSentence` is what the
 * delivery page shows, for both a freshly stored code and a row written before this change (an
 * old raw `lastError` isn't recognized as the structured format and falls through to a neutral
 * sentence — never displayed as is).
 */
const OUTCOME_REASON_PREFIX = "smtp"

export type OutcomeReasonCode = { outcome: SmtpOutcome; reason: SmtpReason | null; responseCode: number | null; enhancedStatus: string | null }

export function encodeOutcomeReason(c: OutcomeReasonCode): string {
  return [OUTCOME_REASON_PREFIX, c.outcome, c.reason ?? "-", c.responseCode ?? "-", c.enhancedStatus ?? "-"].join(":")
}

function decodeOutcomeReason(stored: string): OutcomeReasonCode | null {
  const parts = stored.split(":")
  if (parts.length !== 5 || parts[0] !== OUTCOME_REASON_PREFIX) return null
  const [, outcome, reason, responseCode, enhancedStatus] = parts
  return {
    outcome: outcome as SmtpOutcome,
    reason: reason === "-" ? null : (reason as SmtpReason),
    responseCode: responseCode === "-" ? null : Number(responseCode),
    enhancedStatus: enhancedStatus === "-" ? null : enhancedStatus,
  }
}

/** Why a row is cancelled or failed, as the delivery page names it: a code and, from the server, its reason. */
export type OutboxError = { code: keyof EmailLog["errors"]; reason?: SmtpReason }

const CANCEL_CODES: Partial<Record<string, OutboxError["code"]>> = {
  [MERGED_MEMBER_CANCEL_REASON]: "merged",
  [MEMBER_DELETED_CANCEL_REASON]: "deleted",
  [MEMBER_ADDRESS_CHANGED_REASON]: "addressChanged",
  [PERSONAL_LINK_REVOKED_REASON]: "personalLink",
  [ACCOUNT_LINK_REVOKED_REASON]: "accountLink",
  [LEADER_LINK_REVOKED_REASON]: "leaderLink",
  [REPLACEMENT_LINK_REVOKED_REASON]: "replacementLink",
  [REPLACEMENT_CALL_OVER_REASON]: "replacementOver",
  [AVAILABILITY_LINK_REVOKED_REASON]: "availabilityLink",
  "limit:recipient_per_hour": "tooManyRequests",
  [ORG_INACTIVE_REASON]: "orgInactive",
  [ORG_PENDING_REASON]: "orgPending",
}

/**
 * What the delivery page says of a row's `lastError`: null when there is none, else a code of the
 * catalogue — never the raw text, « technical » for anything unknown (rows written before #598).
 */
export function outboxError(lastError: string | null): OutboxError | null {
  if (!lastError) return null
  const cancelled = Object.hasOwn(CANCEL_CODES, lastError) ? CANCEL_CODES[lastError] : undefined
  if (cancelled) return { code: cancelled }
  const decoded = decodeOutcomeReason(lastError)
  if (!decoded) return { code: "technical" }
  const reason = decoded.reason ?? undefined
  if (decoded.outcome === "rejected_permanent") return { code: "permanent", reason }
  if (decoded.outcome === "failed_temporary") return { code: "temporary", reason }
  return { code: decoded.outcome === "accepted_by_relay" ? "accepted" : "unclassified" }
}

/** The sentence of an error: it states only what is proven, never « délivré ». */
export function outboxErrorText(t: EmailLogTexts, error: OutboxError): string {
  if (error.code === "permanent" || error.code === "temporary") {
    const reason = error.reason && textForCode(t, `${error.code}Reasons`, error.reason)
    return reason ? t(`errors.${error.code}Reason`, { reason }) : t(`errors.${error.code}`)
  }
  return t(`errors.${error.code}` as "errors.technical")
}

/** The name of an email kind; an unknown one is shown as it is, a row whose content can't be read says so. */
export const kindLabel = (t: EmailLogTexts, kind: string | null) => (kind === null ? t("unreadable") : textForCode(t, "kinds", kind) ?? kind)

export type OutboxRow = {
  id: string
  status: string
  attempts: number
  nextAttemptAt: Date
  lastError: string | null
  sentAt: Date | null
  createdAt: Date
}

export type OutboxState = "pending" | "retrying" | "sent" | "failed" | "cancelled"

/**
 * Pending on first try, retrying after a failure, sent, given up after MAX_ATTEMPTS, or cancelled
 * because the organisation was deactivated (#814): never sent, never retried.
 */
export function outboxState(row: Pick<OutboxRow, "status" | "attempts">): OutboxState {
  if (row.status === "sent") return "sent"
  if (row.status === "failed") return "failed"
  if (row.status === "cancelled") return "cancelled"
  return row.attempts > 0 ? "retrying" : "pending"
}

export type OutboxRowView = {
  id: string
  state: OutboxState
  /** Null when the content can't be read any more (its key was rotated away). */
  kind: string | null
  recipient: string
  /** The number of the next attempt while retrying (« essai 2 sur 6 »), null otherwise. */
  attempt: number | null
  error: OutboxError | null
  /** The reason explains a deliberate cancellation (#814, merge), not an error: shown neutral. */
  errorIsCancellation: boolean
  createdAt: Date
  sentAt: Date | null
  nextAttemptAt: Date | null
  canRetry: boolean
}

export function recipientLabel(r: NotificationPayload["recipient"] | undefined): string {
  if (!r) return "—"
  const email = r.email?.trim()
  const name = r.name?.trim()
  if (name && email) return `${name} <${email}>`
  return email || name || r.phone?.trim() || "—"
}

export function outboxRowView(row: OutboxRow, payload: Pick<NotificationPayload, "kind" | "recipient"> | null): OutboxRowView {
  const state = outboxState(row)
  return {
    id: row.id,
    state,
    kind: payload?.kind ?? null,
    recipient: recipientLabel(payload?.recipient),
    attempt: state === "retrying" ? row.attempts + 1 : null,
    error: outboxError(row.lastError),
    errorIsCancellation: state === "cancelled",
    createdAt: row.createdAt,
    sentAt: row.sentAt,
    nextAttemptAt: state === "pending" || state === "retrying" ? row.nextAttemptAt : null,
    // Only a real failure is retryable. A cancelled row (#814, #815: deactivated organisation,
    // deleted member, absorbed record) never is: retrying would email someone who must not get it.
    // The reason check covers a row written as « failed » before the « cancelled » state (#815).
    canRetry: state === "failed" && row.lastError !== MERGED_MEMBER_CANCEL_REASON && row.lastError !== MEMBER_DELETED_CANCEL_REASON,
  }
}

export type OutboxCounts = Record<OutboxState, number>

export function outboxCounts(rows: { state: OutboxState }[]): OutboxCounts {
  const c: OutboxCounts = { pending: 0, retrying: 0, sent: 0, failed: 0, cancelled: 0 }
  for (const r of rows) c[r.state]++
  return c
}

/** One sentence for the top of the page. */
export function outboxHeadline(t: EmailLogTexts, c: OutboxCounts): string {
  if (c.failed > 0) return t("headline.failed", { count: c.failed })
  const waiting = c.pending + c.retrying
  if (waiting > 0) return t("headline.waiting", { count: waiting })
  // Never « tous partis » while the list shows emails that never left (#814).
  if (c.cancelled > 0) return t(c.sent > 0 ? "headline.cancelledRest" : "headline.cancelled", { count: c.cancelled })
  return t("headline.allSent")
}
