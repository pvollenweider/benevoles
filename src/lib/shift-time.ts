// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Shift times are wall-clock times of the shift's date: 00:00 to 23:59, never
 * 24:00, 25:00 or 26:00. After midnight the clock starts again at zero.
 * A shift that runs past midnight has an end time earlier than its start time
 * (22:00 to 02:00): the end is then read as the next morning. A shift that
 * starts after midnight belongs to the next calendar date.
 */
export const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function isValidClock(value: string): boolean {
  return CLOCK_RE.test(value)
}
