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

/** The texts of messages/fr/signup-errors.json (#648). */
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

/** A failure of an admin bulk action: partial results are reported by the caller, this is the whole-request case. */
export function describeBulkFailure(i: FailureInput, what: string): Failure {
  const msg = serverMessage(i.body)
  if (i.network || i.status === undefined) {
    return { kind: "network", title: "Connexion interrompue", message: `${what} : la demande n'a peut-être pas été reçue.`, hint: "L'action a peut-être été appliquée. Rechargez la liste pour vérifier, ou réessayez : les lignes déjà traitées sont ignorées.", retryable: true, maybeRecorded: true }
  }
  if (i.status === 400 || i.status === 409) {
    return { kind: i.status === 400 ? "validation" : "conflict", title: `${what} : refusé`, message: msg ?? "La demande a été refusée.", hint: "Rien n'a été appliqué.", retryable: false, maybeRecorded: false }
  }
  if (i.status === 429) {
    return { kind: "rate_limit", title: "Trop de demandes", message: msg ?? "Trop de demandes en peu de temps.", hint: "Patientez une minute puis réessayez.", retryable: true, maybeRecorded: false }
  }
  return { kind: "server", title: `${what} : erreur du serveur`, message: msg ?? "Une erreur est survenue de notre côté.", hint: "L'action a peut-être été appliquée. Rechargez la liste pour vérifier, ou réessayez : les lignes déjà traitées sont ignorées.", retryable: true, maybeRecorded: i.status >= 500 }
}

/** « 3 appliqués, 1 en échec » for a bulk answer that did part of the work. */
export function partialOutcome(done: number, failed: number, noun = "inscription"): string | null {
  if (failed === 0) return null
  const n = (k: number) => `${k} ${noun}${k > 1 ? "s" : ""}`
  return `${n(done)} traitée${done > 1 ? "s" : ""}, ${n(failed)} en échec : rechargez la liste et réessayez sur celles qui restent.`
}

/** What a failed merge answer means for the organizer: refused, not applied, or unknown. */
export function mergeFailureMessage(status: number, body: { error?: string; notApplied?: boolean } | null): string {
  if (body?.notApplied) return body.error ?? "La fusion n'a pas pu être faite. Rien n'a été modifié."
  if (!body) return "Fusion : erreur du serveur. Rechargez la fiche pour vérifier si la fusion a eu lieu avant de réessayer."
  return describeBulkFailure({ status, body }, "Fusion").message
}
