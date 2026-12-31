// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"

const say = frenchAnswers("memberAnswers")

/**
 * Why an organiser can no longer register or edit this record, or null: an erased record (#516)
 * stays empty, and a merge tombstone (#600) is only a pointer to the kept record, which is the one
 * to register or edit. Emails of both are null, so a lookup by address never finds them.
 */
export function memberWriteRefusal(v: { erasedAt: Date | null; mergedIntoId: string | null }): string | null {
  if (v.erasedAt) return say("record.erased")
  if (v.mergedIntoId) return say("record.merged")
  return null
}
