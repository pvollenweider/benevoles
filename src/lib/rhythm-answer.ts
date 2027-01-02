// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { DEFAULT_LOCALE, sameInEachLanguage } from "@/i18n/locales"
import { viewTexts } from "@/i18n/spoken-texts"
import rhythm from "../../messages/fr/shared/rhythm.json"
import rhythmEnglish from "../../messages/en/shared/rhythm.json"
import { rhythmIn, type Rhythm } from "./rhythm-texts"

const say = viewTexts("rhythm", { fr: rhythm, en: rhythmEnglish })
const sayFrench = viewTexts("rhythm", sameInEachLanguage(rhythm))

/** The rhythm of a repeating shift or a series, in the current language. */
export const rhythmText: Rhythm = (pattern) => rhythmIn((key, values) => say(key, values as never), currentLocale())(pattern)

/** The same as an event's log keeps it: always in French. */
export const frenchRhythm = rhythmIn((key, values) => sayFrench(key, values as never), DEFAULT_LOCALE)
