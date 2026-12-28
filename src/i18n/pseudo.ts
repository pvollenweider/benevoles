// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The pseudo-language (#648): « Prendre la place » becomes « [Prendre la place] ». Any text on the
 * page outside brackets was never moved to the catalogue. Brackets only, no letter changed, so the
 * placeholders and tags of a message stay valid.
 */
export function pseudoMessages<T>(messages: T): T {
  if (typeof messages === "string") return `[${messages}]` as T
  if (messages && typeof messages === "object") {
    return Object.fromEntries(Object.entries(messages).map(([k, v]) => [k, pseudoMessages(v)])) as T
  }
  return messages
}
