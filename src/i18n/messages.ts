// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import frAvailability from "../../messages/fr/availability.json"
import frAvailabilityForm from "../../messages/fr/availability-form.json"
import frCommon from "../../messages/fr/common.json"
import frFooter from "../../messages/fr/footer.json"
import frOrgUnavailable from "../../messages/fr/org-unavailable.json"
import frReplacementCall from "../../messages/fr/replacement-call.json"
import frShiftDecline from "../../messages/fr/shift-decline.json"
import frSignupConfirmation from "../../messages/fr/signup-confirmation.json"
import frWaitlistOffer from "../../messages/fr/waitlist-offer.json"
import { PSEUDO_LOCALE, type AppLocale } from "./locales"
import { pseudoMessages } from "./pseudo"

/**
 * The catalogue (#648): one folder per language, one file per area. French is the reference: its
 * keys are the type every other language must have.
 */
const fr = {
  availability: frAvailability,
  availabilityForm: frAvailabilityForm,
  common: frCommon,
  footer: frFooter,
  orgUnavailable: frOrgUnavailable,
  replacementCall: frReplacementCall,
  shiftDecline: frShiftDecline,
  signupConfirmation: frSignupConfirmation,
  waitlistOffer: frWaitlistOffer,
}
export type Messages = typeof fr

export const messagesFor = (locale: AppLocale): Messages => (locale === PSEUDO_LOCALE ? pseudoMessages(fr) : fr)
