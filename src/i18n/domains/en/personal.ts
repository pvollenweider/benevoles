// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { personalViews as frenchViews } from "../personal"
import appManifestActivity from "../../../../messages/en/activity/personal/app-manifest.json"
import availabilityActivity from "../../../../messages/en/activity/personal/availability.json"
import calendarActivity from "../../../../messages/en/activity/personal/calendar.json"
import handoverActivity from "../../../../messages/en/activity/personal/handover.json"
import missionBriefActivity from "../../../../messages/en/activity/personal/mission-brief.json"
import myAnswersActivity from "../../../../messages/en/activity/personal/my-answers.json"
import myPageActivity from "../../../../messages/en/activity/personal/my-page.json"
import myWorkloadActivity from "../../../../messages/en/activity/personal/my-workload.json"
import pushMessagesActivity from "../../../../messages/en/activity/personal/push-messages.json"
import replacementCallActivity from "../../../../messages/en/activity/personal/replacement-call.json"
import seriesActivity from "../../../../messages/en/activity/personal/series.json"
import shiftDeclineActivity from "../../../../messages/en/activity/personal/shift-decline.json"
import shiftRosterActivity from "../../../../messages/en/activity/personal/shift-roster.json"
import shiftSwapsActivity from "../../../../messages/en/activity/personal/shift-swaps.json"
import teamNotesActivity from "../../../../messages/en/activity/personal/team-notes.json"
import withdrawalActivity from "../../../../messages/en/activity/personal/withdrawal.json"
import absence from "../../../../messages/en/personal/absence.json"
import appManifest from "../../../../messages/en/personal/app-manifest.json"
import availability from "../../../../messages/en/personal/availability.json"
import availabilityForm from "../../../../messages/en/personal/availability-form.json"
import calendar from "../../../../messages/en/personal/calendar.json"
import handover from "../../../../messages/en/personal/handover.json"
import missionBrief from "../../../../messages/en/personal/mission-brief.json"
import myAnswers from "../../../../messages/en/personal/my-answers.json"
import myPage from "../../../../messages/en/personal/my-page.json"
import myWorkload from "../../../../messages/en/personal/my-workload.json"
import pushMessages from "../../../../messages/en/personal/push-messages.json"
import push from "../../../../messages/en/personal/push.json"
import registrationState from "../../../../messages/en/personal/registration-state.json"
import replacementCall from "../../../../messages/en/personal/replacement-call.json"
import replacementPool from "../../../../messages/en/personal/replacement-pool.json"
import series from "../../../../messages/en/personal/series.json"
import shiftDecline from "../../../../messages/en/personal/shift-decline.json"
import shiftRoster from "../../../../messages/en/personal/shift-roster.json"
import shiftSwaps from "../../../../messages/en/personal/shift-swaps.json"
import teamNotes from "../../../../messages/en/personal/team-notes.json"
import withdrawal from "../../../../messages/en/personal/withdrawal.json"

/** The views of messages/en/personal/, one file each: the pages of a person, opened from their personal link. */
export const personalViews: typeof frenchViews = {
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
  pushMessages,
  push,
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

/** What differs for an « Activité »: messages/en/activity/personal/. English has more of them than French: a class has « sessions », not « shifts ». */
export const personalActivity: Changes<typeof frenchViews> = {
  appManifest: appManifestActivity,
  availability: availabilityActivity,
  calendar: calendarActivity,
  handover: handoverActivity,
  missionBrief: missionBriefActivity,
  myAnswers: myAnswersActivity,
  myPage: myPageActivity,
  myWorkload: myWorkloadActivity,
  pushMessages: pushMessagesActivity,
  replacementCall: replacementCallActivity,
  series: seriesActivity,
  shiftDecline: shiftDeclineActivity,
  shiftRoster: shiftRosterActivity,
  shiftSwaps: shiftSwapsActivity,
  teamNotes: teamNotesActivity,
  withdrawal: withdrawalActivity,
}
