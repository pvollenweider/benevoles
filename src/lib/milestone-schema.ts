// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** What the milestone routes accept. Apart from milestones.ts, which the page loads. */
import { z } from "zod"
import { civilDateSchema } from "./civil-date-schema"
import { MILESTONE_TITLE_MAX } from "./milestones"

/** The title as the API accepts it: trimmed, then neither empty nor too long (#1563). */
export const milestoneTitleSchema = z.string().trim().min(1).max(MILESTONE_TITLE_MAX)

/**
 * The due date as the API accepts it: a real calendar day written YYYY-MM-DD, stored at midnight
 * UTC. Not `z.coerce.date()`, which reads "2026-02-30" as 2 March and `null` as 1 January 1970
 * (#1563).
 */
export const milestoneDueDateSchema = civilDateSchema.transform((day) => new Date(`${day}T00:00:00Z`))
