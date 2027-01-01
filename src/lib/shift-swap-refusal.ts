// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { messagesFor } from "@/i18n/messages"
import { eventKindOf } from "./event-kind"
import { SWAP_REASON_TEXTS } from "./shift-swap-reasons"
import type { SwapEndReason } from "./shift-swaps"

/** Why a swap cannot happen, in the current language, for the API, the emails and the organisers' screen. Server only: it reads the whole catalogue. */
export function swapRefusalMessage(code: SwapEndReason, kind?: string | null): string {
  return messagesFor(currentLocale(), eventKindOf(kind)).shiftSwaps.reason[SWAP_REASON_TEXTS[code]]
}
