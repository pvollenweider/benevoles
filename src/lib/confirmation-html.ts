// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { insideSentence } from "@/i18n/current"
import { renderMarkdownWithVariables } from "./markdown"
import { confirmationVariables } from "./message-variables"
import { dayLabel } from "./spoken-time"

/**
 * The event's confirmation message as sanitised HTML, its variables filled for the volunteer and
 * their first shift, rendered by the server (#1864): the success page and the personal page used
 * to render it in the browser, which shipped the Markdown parser and the sanitiser to every phone.
 * Null when the event has no message.
 */
export function confirmationHtml(
  message: string | null | undefined,
  firstName: string,
  firstShift?: { label: string; date: Date | null; startTime: string },
): string | null {
  if (!message?.trim()) return null
  return renderMarkdownWithVariables(message, confirmationVariables(firstName, firstShift && {
    label: firstShift.label,
    day: firstShift.date ? insideSentence(dayLabel(firstShift.date.toISOString().slice(0, 10))) : undefined,
    startTime: firstShift.startTime,
  }))
}
