// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { LOGO_MIN_SIDE, type LogoProblem } from "./org-logo"
import orgSettings from "../../messages/fr/settings/org-settings.json"

// The refusals of a logo, in French until the server's answers carry a language (#1981).
const say = createTranslator({ locale: DEFAULT_LOCALE, messages: { orgSettings }, namespace: "orgSettings" }) as unknown as ReturnType<typeof useTranslations<"orgSettings">>

/** What the upload route answers for a refused logo. */
export const logoRefusal = (problem: LogoProblem): string => say(`logo.errors.${problem}`, { min: LOGO_MIN_SIDE })
