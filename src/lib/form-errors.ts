// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import type { EventPageTexts } from "./event-page-texts"
import { refusalSentences } from "./signup-error-texts"
import type { SignupRefusalReason } from "./signup-refusal"
import type { WorkloadTexts } from "./workload-texts"

/**
 * How an important form explains a failure (#375): what kind it is (their input, a business
 * conflict, the network, the server), whether trying again makes sense, and whether the action
 * may have been recorded anyway. Built on the API error shape `{ error, details? }`.
 */

export type FailureKind = "validation" | "conflict" | "duplicate" | "stale_link" | "busy" | "rate_limit" | "network" | "server" | "unavailable"

export type Failure = {
  kind: FailureKind
  title: string
  /** The server's own sentence when it has one, else a generic one. */
  message: string
  /** The message is the server's sentence, in French whatever the page's language (#648). */
  french?: boolean
  /** What to do now. */
  hint: string
  retryable: boolean
  /** The request may have reached the server: a timeout after the commit, an unreadable answer. */
  maybeRecorded: boolean
}

export type FailureInput = {
  /** HTTP status; absent when the request never got an answer. */
  status?: number
  body?: { error?: unknown; duplicate?: unknown; staleLink?: unknown; busy?: unknown; code?: unknown; refusal?: unknown } | null
  /** fetch threw, or the answer wasn't JSON. */
  network?: boolean
}

const serverMessage = (body: FailureInput["body"]) => (typeof body?.error === "string" && body.error.trim() ? body.error.trim() : null)

/** The texts of messages/fr/signup/signup-errors.json (#648). */
export type SignupErrorTexts = ReturnType<typeof useTranslations<"signupErrors">>

/**
 * A failure of a volunteer's sign-up. Retrying is safe: the server re-sends the link instead of
 * duplicating. Without proof of the address the answer can't say whether the first attempt went
 * through (AUTHZ-01): the emails do, and the hint says so.
 */
export function describeSignupFailure(i: FailureInput, t: SignupErrorTexts, tPage: EventPageTexts, tWorkload: WorkloadTexts): Failure {
  const own = refusalSentences(i.body?.refusal as SignupRefusalReason | undefined, t, tPage, tWorkload)?.join(" ") ?? null
  const failure = describeWith(i, own ?? serverMessage(i.body), t)
  return own === null && failure.message === serverMessage(i.body) ? { ...failure, french: true } : failure
}

function describeWith(i: FailureInput, msg: string | null, t: SignupErrorTexts): Failure {
  if (i.network || i.status === undefined) {
    return {
      kind: "network", title: t("failure.network.title"),
      message: t("failure.network.message"),
      hint: t("failure.retry"),
      retryable: true, maybeRecorded: true,
    }
  }
  if (i.status === 400) {
    return { kind: "validation", title: t("failure.validation.title"), message: msg ?? t("failure.validation.message"), hint: t("failure.validation.hint"), retryable: false, maybeRecorded: false }
  }
  if (i.status === 409 && i.body?.duplicate === true) {
    // Already registered (#1047): the server's sentence says how to get the link back by email.
    return { kind: "duplicate", title: t("failure.duplicate.title"), message: msg ?? t("failure.duplicate.message"), hint: t("failure.duplicate.hint"), retryable: false, maybeRecorded: false }
  }
  if (i.status === 409 && i.body?.staleLink === true) {
    // The link the page was opened with was replaced meanwhile (#1138 follow-up): going back to
    // the planning would hit the same refusal, the newest link is the way on.
    return { kind: "stale_link", title: t("failure.staleLink.title"), message: msg ?? t("failure.staleLink.message"), hint: t("failure.staleLink.hint"), retryable: false, maybeRecorded: false }
  }
  if (i.status === 409 && i.body?.busy === true) {
    // Contention (AUTHZ-04): the transaction rolled back, nothing was recorded; retrying is the way on.
    return { kind: "busy", title: t("failure.busy.title"), message: msg ?? t("failure.busy.message"), hint: t("failure.busy.hint"), retryable: true, maybeRecorded: false }
  }
  if (i.status === 409 && i.body?.code === "workload") {
    // Breaks and workload protection (#1171): the server's sentence says which limit, when, by how much.
    return { kind: "conflict", title: t("failure.workload.title"), message: msg ?? t("failure.workload.message"), hint: t("failure.workload.hint"), retryable: false, maybeRecorded: false }
  }
  if (i.status === 409) {
    return { kind: "conflict", title: t("failure.conflict.title"), message: msg ?? t("failure.conflict.message"), hint: t("failure.conflict.hint"), retryable: false, maybeRecorded: false }
  }
  if (i.status === 403) {
    // A refusal a retry cannot fix (#1591): minimum age not reached, a poste reserved to other
    // answers, or an answer condition (#962, where the form also marks the question). The server's
    // sentence says which shift or answer; changing the choice or the answer is the way on.
    return { kind: "conflict", title: t("failure.forbidden.title"), message: msg ?? t("failure.forbidden.message"), hint: t("failure.forbidden.hint"), retryable: false, maybeRecorded: false }
  }
  if (i.status === 404) {
    // No published event of this organisation at this address any more (#1591): trying again gives
    // the same answer. Its own kind, so the alert offers no « Revenir au planning »: the planning
    // shown is the stale one, reloading the page shows where things stand.
    return { kind: "unavailable", title: t("failure.unavailable.title"), message: msg ?? t("failure.unavailable.message"), hint: t("failure.unavailable.hint"), retryable: false, maybeRecorded: false }
  }
  if (i.status === 429) {
    return { kind: "rate_limit", title: t("failure.rateLimit.title"), message: msg ?? t("failure.rateLimit.message"), hint: t("failure.rateLimit.hint"), retryable: false, maybeRecorded: false }
  }
  return {
    kind: "server", title: t("failure.server.title"),
    message: msg ?? t("failure.server.message"),
    hint: t("failure.retry"),
    retryable: true, maybeRecorded: i.status >= 500,
  }
}

/** The texts of messages/fr/workspace/request-errors.json. */
type BulkTexts = ReturnType<typeof useTranslations<"requestErrors">>

/** A failure of an admin bulk action: partial results are reported by the caller, this is the whole-request case. */
export function describeBulkFailure(t: BulkTexts, i: FailureInput, what: string): Failure {
  const msg = serverMessage(i.body)
  if (i.network || i.status === undefined) {
    return { kind: "network", title: t("bulk.network.title"), message: t("bulk.network.message", { what }), hint: t("bulk.check"), retryable: true, maybeRecorded: true }
  }
  if (i.status === 400 || i.status === 409) {
    return { kind: i.status === 400 ? "validation" : "conflict", title: t("bulk.refused.title", { what }), message: msg ?? t("bulk.refused.message"), hint: t("bulk.refused.hint"), retryable: false, maybeRecorded: false }
  }
  if (i.status === 429) {
    return { kind: "rate_limit", title: t("bulk.tooMany.title"), message: msg ?? t("bulk.tooMany.message"), hint: t("bulk.tooMany.hint"), retryable: true, maybeRecorded: false }
  }
  return { kind: "server", title: t("bulk.server.title", { what }), message: msg ?? t("bulk.server.message"), hint: t("bulk.check"), retryable: true, maybeRecorded: i.status >= 500 }
}

/** What a failed merge answer means for the organizer: refused, not applied, or unknown. */
export function mergeFailureMessage(t: ReturnType<typeof useTranslations<"memberMerge">>, tRequest: BulkTexts, status: number, body: { error?: string; notApplied?: boolean } | null): string {
  if (body?.notApplied) return body.error ?? t("failure.notApplied")
  if (!body) return t("failure.unknown")
  return describeBulkFailure(tRequest, { status, body }, t("failure.what")).message
}
