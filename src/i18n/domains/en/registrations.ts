// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { registrationsViews as frenchViews } from "../registrations"
import addNeedActivity from "../../../../messages/en/activity/registrations/add-need.json"
import callReplacementsActivity from "../../../../messages/en/activity/registrations/call-replacements.json"
import dayOfActivity from "../../../../messages/en/activity/registrations/day-of.json"
import findVolunteersActivity from "../../../../messages/en/activity/registrations/find-volunteers.json"
import frontDeskActivity from "../../../../messages/en/activity/registrations/front-desk.json"
import leaderEmailsActivity from "../../../../messages/en/activity/registrations/leader-emails.json"
import leaderPageActivity from "../../../../messages/en/activity/registrations/leader-page.json"
import manualAddActivity from "../../../../messages/en/activity/registrations/manual-add.json"
import organiserEmailsActivity from "../../../../messages/en/activity/registrations/organiser-emails.json"
import organiserSeriesActivity from "../../../../messages/en/activity/registrations/organiser-series.json"
import registrationAnswersActivity from "../../../../messages/en/activity/registrations/registration-answers.json"
import registrationConfirmationsActivity from "../../../../messages/en/activity/registrations/registration-confirmations.json"
import registrationDecisionsActivity from "../../../../messages/en/activity/registrations/registration-decisions.json"
import registrationListActivity from "../../../../messages/en/activity/registrations/registration-list.json"
import shiftOverrideActivity from "../../../../messages/en/activity/registrations/shift-override.json"
import swapApprovalsActivity from "../../../../messages/en/activity/registrations/swap-approvals.json"
import addNeed from "../../../../messages/en/registrations/add-need.json"
import callReplacements from "../../../../messages/en/registrations/call-replacements.json"
import dayOf from "../../../../messages/en/registrations/day-of.json"
import findVolunteers from "../../../../messages/en/registrations/find-volunteers.json"
import frontDesk from "../../../../messages/en/registrations/front-desk.json"
import leaderEmails from "../../../../messages/en/registrations/leader-emails.json"
import leaderPage from "../../../../messages/en/registrations/leader-page.json"
import manualAdd from "../../../../messages/en/registrations/manual-add.json"
import organiserEmails from "../../../../messages/en/registrations/organiser-emails.json"
import organiserSeries from "../../../../messages/en/registrations/organiser-series.json"
import registrationAnswers from "../../../../messages/en/registrations/registration-answers.json"
import registrationConfirmations from "../../../../messages/en/registrations/registration-confirmations.json"
import registrationDecisions from "../../../../messages/en/registrations/registration-decisions.json"
import registrationList from "../../../../messages/en/registrations/registration-list.json"
import shiftOverride from "../../../../messages/en/registrations/shift-override.json"
import swapApprovals from "../../../../messages/en/registrations/swap-approvals.json"

/** The views of messages/en/registrations/, one file each. */
export const registrationsViews: typeof frenchViews = {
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

/** What differs for an « Activité »: messages/en/activity/registrations/. English has more of them than French: a class has « sessions », not « shifts ». */
export const registrationsActivity: Changes<typeof frenchViews> = {
  addNeed: addNeedActivity,
  callReplacements: callReplacementsActivity,
  dayOf: dayOfActivity,
  findVolunteers: findVolunteersActivity,
  frontDesk: frontDeskActivity,
  leaderEmails: leaderEmailsActivity,
  leaderPage: leaderPageActivity,
  manualAdd: manualAddActivity,
  organiserEmails: organiserEmailsActivity,
  organiserSeries: organiserSeriesActivity,
  registrationAnswers: registrationAnswersActivity,
  registrationConfirmations: registrationConfirmationsActivity,
  registrationDecisions: registrationDecisionsActivity,
  registrationList: registrationListActivity,
  shiftOverride: shiftOverrideActivity,
  swapApprovals: swapApprovalsActivity,
}
