// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { NextResponse } from "next/server"
import { tooManyRequestsResponse } from "@/lib/api-error"
import { rateLimit, getClientIp } from "@/lib/rate-limit"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { confirmSignupConfirmation } from "@/lib/signup-confirmation-server"

const page = frenchAnswers("signupConfirmation")
const say = frenchAnswers("volunteerAnswers")

/**
 * The « Confirmer mon inscription » button of the email (#1253). POST only: the email's link opens
 * a read-only page (/confirmation/[token]) whose button sends this request, so a mail scanner that
 * follows the link, or runs its scripts, confirms nothing. Idempotent: a repeated click returns the
 * result recorded by the first one.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const rl = await rateLimit(getClientIp(req), "signup-email-confirm", 20, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse(page("errors.rate_limited"), { code: "rate_limited" })

  const { token } = await params
  if (!token) return NextResponse.json({ error: say("confirmation.unreadable"), code: "invalid" }, { status: 404 })

  const result = await confirmSignupConfirmation(token)
  if (result.ok) {
    return NextResponse.json({ ok: true, already: result.already, counts: result.counts })
  }
  if (result.reason === "unavailable") return orgUnavailableResponse()
  if (result.reason === "reserved_answer") {
    return NextResponse.json({ error: page("errors.reserved_answer"), code: "reserved_answer" }, { status: 409 })
  }
  const known = result.reason === "invalid" || result.reason === "expired" || result.reason === "replaced" || result.reason === "cancelled" ? result.reason : "full"
  const message = say(`confirmation.${known}`)
  return NextResponse.json({ error: message, code: result.reason === "invalid" ? "invalid" : result.reason }, { status: result.reason === "invalid" ? 404 : 410 })
}
