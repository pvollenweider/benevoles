// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** Wall-clock times as the API reads them. On the server only: shift-time.ts holds the rules. */
import { serverTexts } from "@/i18n/answers"
import { z } from "zod"
import { CLOCK_RE } from "./shift-time"

const common = serverTexts("commonAnswers")

export const clockSchema = z.string().regex(CLOCK_RE, { error: () => common("clock") })

/** First error message of a zod result, for a plain-text `error` field. */
export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? common("invalidData")
}
