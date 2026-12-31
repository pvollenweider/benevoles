// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { z } from "zod"
import { DEFAULT_LOCALE } from "../i18n/locales"
import { brokenPasswordRules } from "./password"
import passwordRules from "../../messages/fr/account/password-rules.json"

// What the server answers about a refused password, in French until its answers carry a language (#1981).
const say = createTranslator({ locale: DEFAULT_LOCALE, messages: { passwordRules }, namespace: "passwordRules" }) as unknown as ReturnType<typeof useTranslations<"passwordRules">>

export function passwordErrors(password: string): string[] {
  return brokenPasswordRules(password).map((id) => say(`rules.${id}`))
}

export const passwordSchema = z.string().superRefine((val, ctx) => {
  for (const err of passwordErrors(val)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: err })
  }
})
