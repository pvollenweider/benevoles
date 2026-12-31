// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { isSignupOpen } from "@/lib/signup-switch"
import { rateLimit, getClientIp, getExactClientIp } from "@/lib/rate-limit"
import { reportError } from "@/lib/report-error"
import { looksAutomated, signupSchema, SIGNUP_ACCEPTED_MESSAGE, signupClosedMessage } from "@/lib/signup"
import { contactEmail } from "@/lib/site"
import { createSignupRequest, signupBlocked } from "@/lib/signup-server"

const say = frenchAnswers("accountAnswers")

/**
 * Self-service sign-up form (#810, part 4b): stores the request and emails a confirmation link.
 * Same answer whatever happens (sent, address already known, automated, too many requests), so
 * the form tells nothing about who has an account. Only a malformed field gets its own message.
 */
export async function POST(req: Request) {
  if (!(await isSignupOpen())) return NextResponse.json({ error: signupClosedMessage(contactEmail()), code: "signup_closed" }, { status: 403 })

  const body = await req.json().catch(() => null)
  const parsed = signupSchema.safeParse(body)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return NextResponse.json({ error: issue?.message ?? say("signup.incomplete"), field: issue?.path?.[0] ?? null }, { status: 400 })
  }

  const accepted = NextResponse.json({ ok: true, message: SIGNUP_ACCEPTED_MESSAGE }, { status: 202 })
  const ip = getClientIp(req)
  const rl = await rateLimit(ip, "signup", 5, 60 * 60 * 1000)
  if (!rl.ok || looksAutomated(parsed.data, Date.now())) return accepted

  try {
    // Block list (#810, part 5): the same answer, nothing stored.
    if (await signupBlocked(parsed.data.email, getExactClientIp(req))) return accepted
    await createSignupRequest(parsed.data)
  } catch (e) {
    reportError("signup.create")(e)
    return NextResponse.json({ error: say("signup.failed") }, { status: 500 })
  }
  return accepted
}
