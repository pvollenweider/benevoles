// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import twoFactor from "../../messages/fr/account/two-factor.json"

// What the server answers about the second factor (pentest F6), in French until its answers carry a language (#1981).
const say = createTranslator({ locale: DEFAULT_LOCALE, messages: { twoFactor }, namespace: "twoFactor" }) as unknown as ReturnType<typeof useTranslations<"twoFactor">>

export const secondFactorAnswer = (reason: keyof typeof twoFactor.answers): string => say(`answers.${reason}`)
