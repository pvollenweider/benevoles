// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { signupViews as frenchViews } from "../signup"
import signupAbsenceActivity from "../../../../messages/en/activity/signup/signup-absence.json"
import signupConfirmationActivity from "../../../../messages/en/activity/signup/signup-confirmation.json"
import signupErrorsActivity from "../../../../messages/en/activity/signup/signup-errors.json"
import signupFieldsActivity from "../../../../messages/en/activity/signup/signup-fields.json"
import signupFormActivity from "../../../../messages/en/activity/signup/signup-form.json"
import signupSuccessActivity from "../../../../messages/en/activity/signup/signup-success.json"
import waitlistOfferActivity from "../../../../messages/en/activity/signup/waitlist-offer.json"
import waitlistStepsActivity from "../../../../messages/en/activity/signup/waitlist-steps.json"
import signupAbsence from "../../../../messages/en/signup/signup-absence.json"
import signupConfirmation from "../../../../messages/en/signup/signup-confirmation.json"
import signupErrors from "../../../../messages/en/signup/signup-errors.json"
import signupFields from "../../../../messages/en/signup/signup-fields.json"
import signupForm from "../../../../messages/en/signup/signup-form.json"
import signupSuccess from "../../../../messages/en/signup/signup-success.json"
import waitlistOffer from "../../../../messages/en/signup/waitlist-offer.json"
import waitlistSteps from "../../../../messages/en/signup/waitlist-steps.json"

/** The views of messages/en/signup/, one file each: signing up: the form, its confirmation, the waiting list. */
export const signupViews: typeof frenchViews = {
  signupAbsence,
  signupConfirmation,
  signupErrors,
  signupFields,
  signupForm,
  signupSuccess,
  waitlistOffer,
  waitlistSteps,
}

/** What differs for an « Activité »: messages/en/activity/signup/. English has more of them than French: a class has « sessions », not « shifts ». */
export const signupActivity: Changes<typeof frenchViews> = {
  signupAbsence: signupAbsenceActivity,
  signupConfirmation: signupConfirmationActivity,
  signupErrors: signupErrorsActivity,
  signupFields: signupFieldsActivity,
  signupForm: signupFormActivity,
  signupSuccess: signupSuccessActivity,
  waitlistOffer: waitlistOfferActivity,
  waitlistSteps: waitlistStepsActivity,
}
