// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import rhythm from "../../messages/fr/shared/rhythm.json"
import { rhythmIn } from "./rhythm-texts"

const say = createTranslator({ locale: DEFAULT_LOCALE, messages: { rhythm }, namespace: "rhythm" })

// The rhythm of a series in the history and the emails the server prepares, in French until they carry a language (#1981).
export const frenchRhythm = rhythmIn((key, values) => say(key, values as never), DEFAULT_LOCALE)
