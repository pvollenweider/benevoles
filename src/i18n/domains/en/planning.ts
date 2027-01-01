// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { planningViews as frenchViews } from "../planning"
import availabilityAnswersActivity from "../../../../messages/en/activity/planning/availability-answers.json"
import availabilityFitActivity from "../../../../messages/en/activity/planning/availability-fit.json"
import draftAnswersActivity from "../../../../messages/en/activity/planning/draft-answers.json"
import draftBoardActivity from "../../../../messages/en/activity/planning/draft-board.json"
import placesActivity from "../../../../messages/en/activity/planning/places.json"
import planningAnswersActivity from "../../../../messages/en/activity/planning/planning-answers.json"
import planningConfirmationsActivity from "../../../../messages/en/activity/planning/planning-confirmations.json"
import posteSettingsActivity from "../../../../messages/en/activity/planning/poste-settings.json"
import proposalAnswersActivity from "../../../../messages/en/activity/planning/proposal-answers.json"
import proposalRunActivity from "../../../../messages/en/activity/planning/proposal-run.json"
import sectorLeadersActivity from "../../../../messages/en/activity/planning/sector-leaders.json"
import sectorsActivity from "../../../../messages/en/activity/planning/sectors.json"
import shareLinkActivity from "../../../../messages/en/activity/planning/share-link.json"
import shiftAssistActivity from "../../../../messages/en/activity/planning/shift-assist.json"
import shiftEditorActivity from "../../../../messages/en/activity/planning/shift-editor.json"
import shiftFieldsActivity from "../../../../messages/en/activity/planning/shift-fields.json"
import shiftListActivity from "../../../../messages/en/activity/planning/shift-list.json"
import shiftRepeatActivity from "../../../../messages/en/activity/planning/shift-repeat.json"
import shiftSeriesActivity from "../../../../messages/en/activity/planning/shift-series.json"
import shiftTimelineActivity from "../../../../messages/en/activity/planning/shift-timeline.json"
import staffingActivity from "../../../../messages/en/activity/planning/staffing.json"
import workloadAnswersActivity from "../../../../messages/en/activity/planning/workload-answers.json"
import availabilityAnswers from "../../../../messages/en/planning/availability-answers.json"
import availabilityFit from "../../../../messages/en/planning/availability-fit.json"
import draftAnswers from "../../../../messages/en/planning/draft-answers.json"
import draftBoard from "../../../../messages/en/planning/draft-board.json"
import places from "../../../../messages/en/planning/places.json"
import planningAnswers from "../../../../messages/en/planning/planning-answers.json"
import planningConfirmations from "../../../../messages/en/planning/planning-confirmations.json"
import posteSettings from "../../../../messages/en/planning/poste-settings.json"
import proposalAnswers from "../../../../messages/en/planning/proposal-answers.json"
import proposalRun from "../../../../messages/en/planning/proposal-run.json"
import sectorLeaders from "../../../../messages/en/planning/sector-leaders.json"
import sectors from "../../../../messages/en/planning/sectors.json"
import shareLink from "../../../../messages/en/planning/share-link.json"
import shiftAssist from "../../../../messages/en/planning/shift-assist.json"
import shiftEditor from "../../../../messages/en/planning/shift-editor.json"
import shiftFields from "../../../../messages/en/planning/shift-fields.json"
import shiftList from "../../../../messages/en/planning/shift-list.json"
import shiftRepeat from "../../../../messages/en/planning/shift-repeat.json"
import shiftSeries from "../../../../messages/en/planning/shift-series.json"
import shiftTimeline from "../../../../messages/en/planning/shift-timeline.json"
import staffingState from "../../../../messages/en/planning/staffing-state.json"
import staffing from "../../../../messages/en/planning/staffing.json"
import workloadAnswers from "../../../../messages/en/planning/workload-answers.json"

/** The views of messages/en/planning/, one file each. */
export const planningViews: typeof frenchViews = {
  availabilityAnswers,
  availabilityFit,
  draftAnswers,
  draftBoard,
  places,
  planningAnswers,
  planningConfirmations,
  posteSettings,
  proposalAnswers,
  proposalRun,
  sectorLeaders,
  sectors,
  shareLink,
  shiftAssist,
  shiftEditor,
  shiftFields,
  shiftList,
  shiftRepeat,
  shiftSeries,
  shiftTimeline,
  staffingState,
  staffing,
  workloadAnswers,
}

/** What differs for an « Activité »: messages/en/activity/planning/. English has more of them than French: a class has « sessions », not « shifts ». */
export const planningActivity: Changes<typeof frenchViews> = {
  availabilityAnswers: availabilityAnswersActivity,
  availabilityFit: availabilityFitActivity,
  draftAnswers: draftAnswersActivity,
  draftBoard: draftBoardActivity,
  places: placesActivity,
  planningAnswers: planningAnswersActivity,
  planningConfirmations: planningConfirmationsActivity,
  posteSettings: posteSettingsActivity,
  proposalAnswers: proposalAnswersActivity,
  proposalRun: proposalRunActivity,
  sectorLeaders: sectorLeadersActivity,
  sectors: sectorsActivity,
  shareLink: shareLinkActivity,
  shiftAssist: shiftAssistActivity,
  shiftEditor: shiftEditorActivity,
  shiftFields: shiftFieldsActivity,
  shiftList: shiftListActivity,
  shiftRepeat: shiftRepeatActivity,
  shiftSeries: shiftSeriesActivity,
  shiftTimeline: shiftTimelineActivity,
  staffing: staffingActivity,
  workloadAnswers: workloadAnswersActivity,
}
