// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import availabilityFitActivity from "../../../messages/fr/activity/planning/availability-fit.json"
import draftAnswersActivity from "../../../messages/fr/activity/planning/draft-answers.json"
import draftBoardActivity from "../../../messages/fr/activity/planning/draft-board.json"
import planningAnswersActivity from "../../../messages/fr/activity/planning/planning-answers.json"
import planningConfirmationsActivity from "../../../messages/fr/activity/planning/planning-confirmations.json"
import posteSettingsActivity from "../../../messages/fr/activity/planning/poste-settings.json"
import proposalRunActivity from "../../../messages/fr/activity/planning/proposal-run.json"
import sectorLeadersActivity from "../../../messages/fr/activity/planning/sector-leaders.json"
import sectorsActivity from "../../../messages/fr/activity/planning/sectors.json"
import shiftEditorActivity from "../../../messages/fr/activity/planning/shift-editor.json"
import shiftFieldsActivity from "../../../messages/fr/activity/planning/shift-fields.json"
import shiftListActivity from "../../../messages/fr/activity/planning/shift-list.json"
import shiftRepeatActivity from "../../../messages/fr/activity/planning/shift-repeat.json"
import shiftSeriesActivity from "../../../messages/fr/activity/planning/shift-series.json"
import shiftTimelineActivity from "../../../messages/fr/activity/planning/shift-timeline.json"
import staffingActivity from "../../../messages/fr/activity/planning/staffing.json"
import availabilityAnswers from "../../../messages/fr/planning/availability-answers.json"
import availabilityFit from "../../../messages/fr/planning/availability-fit.json"
import draftAnswers from "../../../messages/fr/planning/draft-answers.json"
import draftBoard from "../../../messages/fr/planning/draft-board.json"
import places from "../../../messages/fr/planning/places.json"
import planningAnswers from "../../../messages/fr/planning/planning-answers.json"
import planningConfirmations from "../../../messages/fr/planning/planning-confirmations.json"
import posteSettings from "../../../messages/fr/planning/poste-settings.json"
import proposalAnswers from "../../../messages/fr/planning/proposal-answers.json"
import proposalRun from "../../../messages/fr/planning/proposal-run.json"
import sectorLeaders from "../../../messages/fr/planning/sector-leaders.json"
import sectors from "../../../messages/fr/planning/sectors.json"
import shareLink from "../../../messages/fr/planning/share-link.json"
import shiftAssist from "../../../messages/fr/planning/shift-assist.json"
import shiftEditor from "../../../messages/fr/planning/shift-editor.json"
import shiftFields from "../../../messages/fr/planning/shift-fields.json"
import shiftList from "../../../messages/fr/planning/shift-list.json"
import shiftRepeat from "../../../messages/fr/planning/shift-repeat.json"
import shiftSeries from "../../../messages/fr/planning/shift-series.json"
import shiftTimeline from "../../../messages/fr/planning/shift-timeline.json"
import staffingState from "../../../messages/fr/planning/staffing-state.json"
import staffing from "../../../messages/fr/planning/staffing.json"
import workloadAnswers from "../../../messages/fr/planning/workload-answers.json"

/** The views of messages/fr/planning/, one file each. */
export const planningViews = {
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
  staffing,
  staffingState,
  workloadAnswers,
}

/** What differs for an « Activité »: messages/fr/activity/planning/, one file per view with such texts. */
export const planningActivity = {
  availabilityFit: availabilityFitActivity,
  draftAnswers: draftAnswersActivity,
  draftBoard: draftBoardActivity,
  planningAnswers: planningAnswersActivity,
  planningConfirmations: planningConfirmationsActivity,
  posteSettings: posteSettingsActivity,
  proposalRun: proposalRunActivity,
  sectorLeaders: sectorLeadersActivity,
  sectors: sectorsActivity,
  shiftEditor: shiftEditorActivity,
  shiftFields: shiftFieldsActivity,
  shiftList: shiftListActivity,
  shiftRepeat: shiftRepeatActivity,
  shiftSeries: shiftSeriesActivity,
  shiftTimeline: shiftTimelineActivity,
  staffing: staffingActivity,
}
