// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import signupConfirmationActivity from "../../../messages/fr/activity/signup/signup-confirmation.json"
import signupErrorsActivity from "../../../messages/fr/activity/signup/signup-errors.json"
import signupFieldsActivity from "../../../messages/fr/activity/signup/signup-fields.json"
import signupFormActivity from "../../../messages/fr/activity/signup/signup-form.json"
import signupSuccessActivity from "../../../messages/fr/activity/signup/signup-success.json"
import signupAbsence from "../../../messages/fr/signup/signup-absence.json"
import signupConfirmation from "../../../messages/fr/signup/signup-confirmation.json"
import signupErrors from "../../../messages/fr/signup/signup-errors.json"
import signupFields from "../../../messages/fr/signup/signup-fields.json"
import signupForm from "../../../messages/fr/signup/signup-form.json"
import signupSuccess from "../../../messages/fr/signup/signup-success.json"
import waitlistOffer from "../../../messages/fr/signup/waitlist-offer.json"
import waitlistSteps from "../../../messages/fr/signup/waitlist-steps.json"

/** The views of messages/fr/signup/, one file each: signing up: the form, its confirmation, the waiting list. */
export const signupViews = {
  signupAbsence,
  signupConfirmation,
  signupErrors,
  signupFields,
  signupForm,
  signupSuccess,
  waitlistOffer,
  waitlistSteps,
}

/** What differs for an « Activité »: messages/fr/activity/signup/, one file per view with such texts. */
export const signupActivity = {
  signupConfirmation: signupConfirmationActivity,
  signupErrors: signupErrorsActivity,
  signupFields: signupFieldsActivity,
  signupForm: signupFormActivity,
  signupSuccess: signupSuccessActivity,
}
