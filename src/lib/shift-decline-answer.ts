// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import { answerDay, type ShiftDeclineState } from "./shift-declines"

const page = frenchAnswers("shiftDecline")
const say = frenchAnswers("volunteerAnswers")

/** The sentence of a POST answer that cannot record anything. */
export function shiftDeclineUnavailableMessage(state: Exclude<ShiftDeclineState, { kind: "open" }> | { kind: "deleted" }, timeZone = "UTC"): string {
  return state.kind === "declined" ? say("alreadyDeclined", { day: answerDay(state.declinedAt, timeZone) }) : page(`errors.${state.kind}`)
}
