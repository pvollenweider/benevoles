// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import twoFactor from "../../messages/fr/account/two-factor.json"
import twoFactorEnglish from "../../messages/en/account/two-factor.json"

// What the server answers about the second factor (pentest F6), in the reader's language.
const say = viewTexts("twoFactor", { fr: twoFactor, en: twoFactorEnglish })

export const secondFactorAnswer = (reason: keyof typeof twoFactor.answers): string => say(`answers.${reason}`)
