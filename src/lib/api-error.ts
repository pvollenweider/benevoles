// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { firstIssueMessage } from "./shift-time-schema"
import { serverTexts } from "@/i18n/answers"
import { NextResponse } from "next/server"
import type { z } from "zod"

import type { SignupRefusalReason } from "./signup-refusal"
import { TOO_LONG_MESSAGE } from "./text-limits"

const common = serverTexts("commonAnswers")

/**
 * One error shape for every API route (#320): `{ error: string, details?: unknown }`.
 * `error` is always a sentence in the reader's language, which the client can show as is; `details`
 * carries structured data when useful (field errors of a validation failure).
 */

/** Message naming the invalid fields, e.g. "Données invalides (email, phone)." */
export function invalidFieldsMessage(error: z.ZodError): string {
  const fields = [...new Set(error.issues.map((i) => i.path.join(".")).filter(Boolean))]
  return fields.length ? common("invalidFields", { fields: fields.join(", ") }) : common("invalidData")
}

/**
 * 400 for a failed zod parse. Zod's default messages are English, so the generic message names
 * the fields; `useIssueMessage` returns the first issue's own message instead, for schemas that
 * define their own messages (shift times).
 */
export function validationError(error: z.ZodError, opts: { useIssueMessage?: boolean } = {}) {
  // A text over its cap (text-limits.ts) names the field and the cap, whatever the route's mode.
  const tooLong = error.issues.find((i) => i.code === "too_big" && TOO_LONG_MESSAGE.test(i.message))
  const message = tooLong ? tooLong.message : opts.useIssueMessage ? firstIssueMessage(error) : invalidFieldsMessage(error)
  return NextResponse.json({ error: message, details: error.flatten() }, { status: 400 })
}

/**
 * Return a 404 "Not found" JSON response.
 * If `message` is provided, use it as the `error` value;
 * otherwise default to `"Non trouvé"`.
 */
export function notFoundResponse(message = common("notFound"), code?: string) {
  return NextResponse.json({ error: message, code }, { status: 404 })
}

/**
 * Return a 429 "Too many requests" JSON response.
 * If `message` is provided, use it as the `error` value;
 * otherwise default to `"Trop de tentatives."`. `opts.headers` carries
 * extra headers such as `Retry-After`, unchanged; `opts.code` a stable code for a page of the catalogue (#648), `opts.refusal` the sign-up's.
 */
export function tooManyRequestsResponse(message = common("tooMany"), opts: { headers?: HeadersInit; code?: string; refusal?: SignupRefusalReason } = {}) {
  return NextResponse.json({ error: message, code: opts.code, refusal: opts.refusal }, { status: 429, headers: opts.headers })
}
