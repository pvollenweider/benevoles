// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import frAbsence from "../../messages/fr/absence.json"
import frAvailability from "../../messages/fr/availability.json"
import frAvailabilityForm from "../../messages/fr/availability-form.json"
import frCalendar from "../../messages/fr/calendar.json"
import frCommon from "../../messages/fr/common.json"
import frEmails from "../../messages/fr/emails.json"
import frEventPage from "../../messages/fr/event-page.json"
import frWorkload from "../../messages/fr/workload.json"
import frRhythm from "../../messages/fr/rhythm.json"
import frSignupAbsence from "../../messages/fr/signup-absence.json"
import frSignupErrors from "../../messages/fr/signup-errors.json"
import frSignupFields from "../../messages/fr/signup-fields.json"
import frSignupForm from "../../messages/fr/signup-form.json"
import frEventSchedule from "../../messages/fr/event-schedule.json"
import frFooter from "../../messages/fr/footer.json"
import frInvitationEmails from "../../messages/fr/invitation-emails.json"
import frLinkRequest from "../../messages/fr/link-request.json"
import frMissionBrief from "../../messages/fr/mission-brief.json"
import frMyAnswers from "../../messages/fr/my-answers.json"
import frMyPage from "../../messages/fr/my-page.json"
import frMyWorkload from "../../messages/fr/my-workload.json"
import frReplacementPool from "../../messages/fr/replacement-pool.json"
import frTeamNotes from "../../messages/fr/team-notes.json"
import frShiftSwaps from "../../messages/fr/shift-swaps.json"
import frShiftRoster from "../../messages/fr/shift-roster.json"
import frOrgPage from "../../messages/fr/org-page.json"
import frOrgUnavailable from "../../messages/fr/org-unavailable.json"
import frPush from "../../messages/fr/push.json"
import frRegistrationState from "../../messages/fr/registration-state.json"
import frRegistrationEmails from "../../messages/fr/registration-emails.json"
import frReminderEmails from "../../messages/fr/reminder-emails.json"
import frReplacementCall from "../../messages/fr/replacement-call.json"
import frSeries from "../../messages/fr/series.json"
import frSeriesEmails from "../../messages/fr/series-emails.json"
import frShiftDecline from "../../messages/fr/shift-decline.json"
import frShiftInfo from "../../messages/fr/shift-info.json"
import frSignupConfirmation from "../../messages/fr/signup-confirmation.json"
import frSignupSuccess from "../../messages/fr/signup-success.json"
import frVolunteerEmails from "../../messages/fr/volunteer-emails.json"
import frWaitlistOffer from "../../messages/fr/waitlist-offer.json"
import frWaitlistSteps from "../../messages/fr/waitlist-steps.json"
import frWithdrawal from "../../messages/fr/withdrawal.json"
import { PSEUDO_LOCALE, type AppLocale } from "./locales"
import { pseudoMessages } from "./pseudo"

/**
 * The catalogue (#648): one folder per language, one file per area. French is the reference: its
 * keys are the type every other language must have.
 */
const fr = {
  absence: frAbsence,
  availability: frAvailability,
  availabilityForm: frAvailabilityForm,
  calendar: frCalendar,
  common: frCommon,
  emails: frEmails,
  eventPage: frEventPage,
  rhythm: frRhythm,
  workload: frWorkload,
  signupAbsence: frSignupAbsence,
  signupErrors: frSignupErrors,
  signupFields: frSignupFields,
  signupForm: frSignupForm,
  eventSchedule: frEventSchedule,
  footer: frFooter,
  invitationEmails: frInvitationEmails,
  linkRequest: frLinkRequest,
  missionBrief: frMissionBrief,
  myAnswers: frMyAnswers,
  myPage: frMyPage,
  myWorkload: frMyWorkload,
  replacementPool: frReplacementPool,
  teamNotes: frTeamNotes,
  shiftSwaps: frShiftSwaps,
  shiftRoster: frShiftRoster,
  orgPage: frOrgPage,
  orgUnavailable: frOrgUnavailable,
  push: frPush,
  registrationState: frRegistrationState,
  registrationEmails: frRegistrationEmails,
  reminderEmails: frReminderEmails,
  replacementCall: frReplacementCall,
  series: frSeries,
  seriesEmails: frSeriesEmails,
  shiftDecline: frShiftDecline,
  shiftInfo: frShiftInfo,
  signupConfirmation: frSignupConfirmation,
  signupSuccess: frSignupSuccess,
  volunteerEmails: frVolunteerEmails,
  waitlistOffer: frWaitlistOffer,
  waitlistSteps: frWaitlistSteps,
  withdrawal: frWithdrawal,
}
export type Messages = typeof fr

export const messagesFor = (locale: AppLocale): Messages => (locale === PSEUDO_LOCALE ? pseudoMessages(fr) : fr)
