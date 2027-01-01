// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import { z } from "zod"
import { brokenPasswordRules } from "./password"
import passwordRules from "../../messages/fr/account/password-rules.json"
import passwordRulesEnglish from "../../messages/en/account/password-rules.json"

// What the server answers about a refused password, in the reader's language.
const say = viewTexts("passwordRules", { fr: passwordRules, en: passwordRulesEnglish })

export function passwordErrors(password: string): string[] {
  return brokenPasswordRules(password).map((id) => say(`rules.${id}`))
}

export const passwordSchema = z.string().superRefine((val, ctx) => {
  for (const err of passwordErrors(val)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: err })
  }
})
