// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import availabilityActivity from "../../../messages/fr/activity/personal/availability.json"
import handoverActivity from "../../../messages/fr/activity/personal/handover.json"
import missionBriefActivity from "../../../messages/fr/activity/personal/mission-brief.json"
import myAnswersActivity from "../../../messages/fr/activity/personal/my-answers.json"
import seriesActivity from "../../../messages/fr/activity/personal/series.json"
import shiftRosterActivity from "../../../messages/fr/activity/personal/shift-roster.json"
import shiftSwapsActivity from "../../../messages/fr/activity/personal/shift-swaps.json"
import withdrawalActivity from "../../../messages/fr/activity/personal/withdrawal.json"
import absence from "../../../messages/fr/personal/absence.json"
import appManifest from "../../../messages/fr/personal/app-manifest.json"
import availability from "../../../messages/fr/personal/availability.json"
import availabilityForm from "../../../messages/fr/personal/availability-form.json"
import calendar from "../../../messages/fr/personal/calendar.json"
import handover from "../../../messages/fr/personal/handover.json"
import missionBrief from "../../../messages/fr/personal/mission-brief.json"
import myAnswers from "../../../messages/fr/personal/my-answers.json"
import myPage from "../../../messages/fr/personal/my-page.json"
import myWorkload from "../../../messages/fr/personal/my-workload.json"
import pushMessages from "../../../messages/fr/personal/push-messages.json"
import push from "../../../messages/fr/personal/push.json"
import registrationState from "../../../messages/fr/personal/registration-state.json"
import replacementCall from "../../../messages/fr/personal/replacement-call.json"
import replacementPool from "../../../messages/fr/personal/replacement-pool.json"
import series from "../../../messages/fr/personal/series.json"
import shiftDecline from "../../../messages/fr/personal/shift-decline.json"
import shiftRoster from "../../../messages/fr/personal/shift-roster.json"
import shiftSwaps from "../../../messages/fr/personal/shift-swaps.json"
import teamNotes from "../../../messages/fr/personal/team-notes.json"
import withdrawal from "../../../messages/fr/personal/withdrawal.json"

/** The views of messages/fr/personal/, one file each: the pages of a person, opened from their personal link. */
export const personalViews = {
  absence,
  appManifest,
  availability,
  availabilityForm,
  calendar,
  handover,
  missionBrief,
  myAnswers,
  myPage,
  myWorkload,
  push,
  pushMessages,
  registrationState,
  replacementCall,
  replacementPool,
  series,
  shiftDecline,
  shiftRoster,
  shiftSwaps,
  teamNotes,
  withdrawal,
}

/** What differs for an « Activité »: messages/fr/activity/personal/, one file per view with such texts. */
export const personalActivity = {
  availability: availabilityActivity,
  handover: handoverActivity,
  missionBrief: missionBriefActivity,
  myAnswers: myAnswersActivity,
  series: seriesActivity,
  shiftRoster: shiftRosterActivity,
  shiftSwaps: shiftSwapsActivity,
  withdrawal: withdrawalActivity,
}
