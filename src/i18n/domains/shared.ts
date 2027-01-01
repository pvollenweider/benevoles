// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import shiftInfoActivity from "../../../messages/fr/activity/shared/shift-info.json"
import volunteerAnswersActivity from "../../../messages/fr/activity/shared/volunteer-answers.json"
import cancelDeadline from "../../../messages/fr/shared/cancel-deadline.json"
import common from "../../../messages/fr/shared/common.json"
import loadError from "../../../messages/fr/shared/load-error.json"
import replies from "../../../messages/fr/shared/replies.json"
import rhythm from "../../../messages/fr/shared/rhythm.json"
import shiftInfo from "../../../messages/fr/shared/shift-info.json"
import volunteerAnswers from "../../../messages/fr/shared/volunteer-answers.json"
import workload from "../../../messages/fr/shared/workload.json"

/** The views of messages/fr/shared/, one file each: what several of these pages and emails say. */
export const sharedViews = {
  cancelDeadline,
  common,
  loadError,
  replies,
  rhythm,
  shiftInfo,
  volunteerAnswers,
  workload,
}

/** What differs for an « Activité »: messages/fr/activity/shared/, one file per view with such texts. */
export const sharedActivity = {
  shiftInfo: shiftInfoActivity,
  volunteerAnswers: volunteerAnswersActivity,
}
