// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from "vitest"
import { matchPauses } from "../narration-pauses"

const p = (end: number, length: number) => ({ start: end - length, end })

test("short lines: every boundary keeps its own pause, sentence breaks are left aside", () => {
  const pauses = [p(3890, 500), p(5920, 840), p(8540, 600), p(11460, 800), p(14400, 625), p(17900, 600)]
  expect(matchPauses(pauses, [6000, 8800, 11200, 14700])).toEqual([pauses[1], pauses[2], pauses[3], pauses[4]])
})

test("a clear chapter pause wins over a slightly closer sentence break", () => {
  const pauses = [p(4800, 300), p(6000, 1500)]
  expect(matchPauses(pauses, [4900])).toEqual([pauses[1]])
})

test("fewer pauses than boundaries gives nothing", () => {
  expect(matchPauses([p(1000, 300)], [900, 2000])).toBeNull()
})
