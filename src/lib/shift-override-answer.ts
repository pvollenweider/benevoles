// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import shiftOverride from "../../messages/fr/registrations/shift-override.json"
import shiftOverrideEnglish from "../../messages/en/registrations/shift-override.json"
import { overrideStateSentence, type OverrideTexts, type ShiftOverrideBody, type ShiftOverrideNeed, type ShiftWords } from "./shift-override"

/** What the routes answer and log about a full, closed or cancelled shift, in the reader's language. */
const french = viewTexts("shiftOverride", { fr: shiftOverride, en: shiftOverrideEnglish }) as unknown as OverrideTexts

/** The refusal on a cancelled shift: the organiser reopens it first. */
export const cancelledShiftMessage = (label?: string): string => (label ? french("refused.cancelledNamed", { label }) : french("refused.cancelled"))

/** The plain message of the refusal, for a client that does not show the dialog. */
export function shiftOverrideError(needs: ShiftOverrideNeed[]): string {
  return needs.length > 1 ? french("refused.many", { count: String(needs.length) }) : french("refused.one", { reason: overrideStateSentence(french, needs[0]) })
}

/** The 409 body: the sentence, and each shift for the dialog. */
export function shiftOverrideBody(needs: (ShiftOverrideNeed & ShiftWords)[]): ShiftOverrideBody {
  return { error: shiftOverrideError(needs), code: "shift_override", shifts: needs }
}

