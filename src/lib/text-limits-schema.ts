// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from "zod"
import { tooLong, type LimitedField } from "./text-limit-answer"
import { MEMBER_TAG_MAX, MEMBER_TAGS_MAX } from "./text-limits"

/** Not empty once trimmed (#1565): a shift's poste name and label, on creation and on update. */
export const notBlank = (value: string) => value.trim().length > 0

/** A string capped at `max` characters, with a French message naming the field (text-limits.ts). */
export function cappedText(max: number, field: LimitedField) {
  return z.string().max(max, { message: tooLong(field, max) })
}

/** A member's tags: how many, and how long each (text-limits.ts). */
export const memberTagsSchema = z.array(z.string().max(MEMBER_TAG_MAX)).max(MEMBER_TAGS_MAX)
