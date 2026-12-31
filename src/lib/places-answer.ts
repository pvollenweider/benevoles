// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import places from "../../messages/fr/planning/places.json"

// The refusals about the places, in French until a request carries its language (#1981).
export const frenchPlaces = createTranslator({ locale: DEFAULT_LOCALE, messages: { places }, namespace: "places" }) as unknown as ReturnType<typeof useTranslations<"places">>
