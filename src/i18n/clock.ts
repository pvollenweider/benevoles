// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { isFrench } from "./current"

const two = (n: number) => String(n).padStart(2, "0")

/**
 * A time of day, read modulo 24: « 9h », « 9h30 » in French (« 09h30 » when `pad`, « 9 h 30 » when
 * `spaced`), « 09:30 » in English whatever the form. `bound`: the end of a
 * part of the day, where midnight stays « 24h » (« 18h à 24h »).
 */
export function clockText(hours: number, minutes: number, form: { pad?: boolean; spaced?: boolean; bound?: boolean } = {}): string {
  const h = form.bound ? hours : ((hours % 24) + 24) % 24
  if (!isFrench()) return `${two(h)}:${two(minutes)}`
  const hour = form.pad ? two(h) : String(h)
  if (form.spaced) return minutes === 0 ? `${hour} h` : `${hour} h ${two(minutes)}`
  return minutes === 0 ? `${hour}h` : `${hour}h${two(minutes)}`
}

/** A length of time in a narrow place: « 3h30 » in French, « 3 h 30 » in English (« 3h30 » reads as a time there). */
export function shortDuration(hours: number, minutes: number): string {
  const space = isFrench() ? "" : " "
  return minutes === 0 ? `${hours}${space}h` : `${hours}${space}h${space}${two(minutes)}`
}
