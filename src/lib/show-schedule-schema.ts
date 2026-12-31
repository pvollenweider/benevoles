// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { clockSchema } from "./shift-time-schema"
import { civilDateSchema } from "./civil-date-schema"
import { z } from "zod"

import { cappedText } from "./text-limits-schema"
import { SHOW_NAME_MAX, SHOW_SCHEDULE_MAX } from "./text-limits"


/** The shows of an event's schedule, as the create and update routes of an event receive them. */
export const showScheduleSchema = z.array(z.object({
  name: cappedText(SHOW_NAME_MAX, "showName"),
  date: civilDateSchema,
  // « HH:MM » like a shift's times (#1564): the display computes with them.
  startTime: clockSchema,
  endTime: clockSchema,
})).max(SHOW_SCHEDULE_MAX)
