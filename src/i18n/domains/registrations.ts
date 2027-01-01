// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import addNeedActivity from "../../../messages/fr/activity/registrations/add-need.json"
import dayOfActivity from "../../../messages/fr/activity/registrations/day-of.json"
import findVolunteersActivity from "../../../messages/fr/activity/registrations/find-volunteers.json"
import frontDeskActivity from "../../../messages/fr/activity/registrations/front-desk.json"
import leaderEmailsActivity from "../../../messages/fr/activity/registrations/leader-emails.json"
import leaderPageActivity from "../../../messages/fr/activity/registrations/leader-page.json"
import manualAddActivity from "../../../messages/fr/activity/registrations/manual-add.json"
import organiserEmailsActivity from "../../../messages/fr/activity/registrations/organiser-emails.json"
import registrationAnswersActivity from "../../../messages/fr/activity/registrations/registration-answers.json"
import registrationConfirmationsActivity from "../../../messages/fr/activity/registrations/registration-confirmations.json"
import registrationListActivity from "../../../messages/fr/activity/registrations/registration-list.json"
import swapApprovalsActivity from "../../../messages/fr/activity/registrations/swap-approvals.json"
import addNeed from "../../../messages/fr/registrations/add-need.json"
import callReplacements from "../../../messages/fr/registrations/call-replacements.json"
import dayOf from "../../../messages/fr/registrations/day-of.json"
import findVolunteers from "../../../messages/fr/registrations/find-volunteers.json"
import frontDesk from "../../../messages/fr/registrations/front-desk.json"
import leaderEmails from "../../../messages/fr/registrations/leader-emails.json"
import leaderPage from "../../../messages/fr/registrations/leader-page.json"
import manualAdd from "../../../messages/fr/registrations/manual-add.json"
import organiserEmails from "../../../messages/fr/registrations/organiser-emails.json"
import organiserSeries from "../../../messages/fr/registrations/organiser-series.json"
import registrationAnswers from "../../../messages/fr/registrations/registration-answers.json"
import registrationConfirmations from "../../../messages/fr/registrations/registration-confirmations.json"
import registrationDecisions from "../../../messages/fr/registrations/registration-decisions.json"
import registrationList from "../../../messages/fr/registrations/registration-list.json"
import shiftOverride from "../../../messages/fr/registrations/shift-override.json"
import swapApprovals from "../../../messages/fr/registrations/swap-approvals.json"

/** The views of messages/fr/registrations/, one file each. */
export const registrationsViews = {
  addNeed,
  callReplacements,
  dayOf,
  findVolunteers,
  frontDesk,
  leaderEmails,
  leaderPage,
  manualAdd,
  organiserEmails,
  organiserSeries,
  registrationAnswers,
  registrationConfirmations,
  registrationDecisions,
  registrationList,
  shiftOverride,
  swapApprovals,
}

/** What differs for an « Activité »: messages/fr/activity/registrations/, one file per view with such texts. */
export const registrationsActivity = {
  addNeed: addNeedActivity,
  dayOf: dayOfActivity,
  findVolunteers: findVolunteersActivity,
  frontDesk: frontDeskActivity,
  leaderEmails: leaderEmailsActivity,
  leaderPage: leaderPageActivity,
  manualAdd: manualAddActivity,
  organiserEmails: organiserEmailsActivity,
  registrationAnswers: registrationAnswersActivity,
  registrationConfirmations: registrationConfirmationsActivity,
  registrationList: registrationListActivity,
  swapApprovals: swapApprovalsActivity,
}
