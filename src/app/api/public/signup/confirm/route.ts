// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { tooManyRequestsResponse } from "@/lib/api-error"
import { isSignupOpen } from "@/lib/signup-switch"
import { rateLimit, getClientIp, getExactClientIp } from "@/lib/rate-limit"
import { signupClosedMessage } from "@/lib/signup"
import { contactEmail } from "@/lib/site"
import { confirmSignupRequest } from "@/lib/signup-server"

const say = frenchAnswers("accountAnswers")

const MESSAGES = {
  unknown: say("signup.unknown"),
  expired: say("signup.expired"),
  used: say("signup.used"),
  taken: say("signup.taken"),
} as const

/**
 * The « Confirmer » button of the confirmation page (#810, part 4b), never the link itself: mail
 * scanners open links. Creates the organisation awaiting validation and its owner account, then
 * hands back the account activation link (choose a password).
 */
export async function POST(req: Request) {
  if (!(await isSignupOpen())) return NextResponse.json({ error: signupClosedMessage(contactEmail()), code: "signup_closed" }, { status: 403 })
  const ip = getClientIp(req)
  const rl = await rateLimit(ip, "signup-confirm", 20, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse(say("signup.tooMany"))

  const body = await req.json().catch(() => null) as { token?: unknown } | null
  const token = typeof body?.token === "string" ? body.token : ""
  if (!token) return NextResponse.json({ error: MESSAGES.unknown, code: "unknown" }, { status: 400 })

  const result = await confirmSignupRequest(token, new Date(), getExactClientIp(req))
  if (!result.ok) return NextResponse.json({ error: MESSAGES[result.reason], code: result.reason }, { status: result.reason === "unknown" ? 404 : 409 })
  return NextResponse.json({ ok: true, inviteUrl: result.inviteUrl })
}
