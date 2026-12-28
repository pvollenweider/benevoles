// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import frWaitlistOffer from "../../messages/fr/waitlist-offer.json"
import { PSEUDO_LOCALE, type AppLocale } from "./locales"
import { pseudoMessages } from "./pseudo"

/**
 * The catalogue (#648): one folder per language, one file per area. French is the reference: its
 * keys are the type every other language must have.
 */
const fr = { waitlistOffer: frWaitlistOffer }
export type Messages = typeof fr

export const messagesFor = (locale: AppLocale): Messages => (locale === PSEUDO_LOCALE ? pseudoMessages(fr) : fr)
