// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { sharedViews as frenchViews } from "../shared"
import cancelDeadlineActivity from "../../../../messages/en/activity/shared/cancel-deadline.json"
import repliesActivity from "../../../../messages/en/activity/shared/replies.json"
import shiftInfoActivity from "../../../../messages/en/activity/shared/shift-info.json"
import volunteerAnswersActivity from "../../../../messages/en/activity/shared/volunteer-answers.json"
import workloadActivity from "../../../../messages/en/activity/shared/workload.json"
import cancelDeadline from "../../../../messages/en/shared/cancel-deadline.json"
import common from "../../../../messages/en/shared/common.json"
import loadError from "../../../../messages/en/shared/load-error.json"
import replies from "../../../../messages/en/shared/replies.json"
import rhythm from "../../../../messages/en/shared/rhythm.json"
import shiftInfo from "../../../../messages/en/shared/shift-info.json"
import volunteerAnswers from "../../../../messages/en/shared/volunteer-answers.json"
import workload from "../../../../messages/en/shared/workload.json"

/** The views of messages/en/shared/, one file each: what several of these pages and emails say. */
export const sharedViews: typeof frenchViews = {
  cancelDeadline,
  common,
  loadError,
  replies,
  rhythm,
  shiftInfo,
  volunteerAnswers,
  workload,
}

/** What differs for an « Activité »: messages/en/activity/shared/. English has more of them than French: a class has « sessions », not « shifts ». */
export const sharedActivity: Changes<typeof frenchViews> = {
  cancelDeadline: cancelDeadlineActivity,
  replies: repliesActivity,
  shiftInfo: shiftInfoActivity,
  volunteerAnswers: volunteerAnswersActivity,
  workload: workloadActivity,
}
