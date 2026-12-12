// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { randomInt } from "node:crypto"

/**
 * A minimum response time for the public forms that answer the same JSON whether an address is
 * known or not (password recovery, « je n'ai plus mon lien », « réactiver mon espace »).
 *
 * Why: the known-address path writes to the database (a token, an outbox row) and the unknown one
 * does not, so the known one answers measurably slower, and a visitor who times the answer learns
 * which addresses exist. The email itself already leaves after the response (deliverAfterResponse),
 * so the difference is the database work. Both paths now answer no sooner than the floor.
 *
 * What it does not do: it is a floor, not constant time. A request whose real work takes longer
 * than the floor is not slowed, so the floor has to sit above the slow path under normal load; a
 * database under heavy load can still push the known path past it. The jitter keeps the floor
 * itself from being a fixed value to subtract. Measured by the test of each route, not guaranteed
 * under load.
 */
export const RESPONSE_FLOOR_MS = 600
export const RESPONSE_JITTER_MS = 150

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Waits until `floorMs` plus a random `0..jitterMs` have passed since `startedAt` (performance.now()). */
export async function holdResponseFloor(
  startedAt: number,
  opts: { floorMs?: number; jitterMs?: number } = {},
): Promise<void> {
  const floor = opts.floorMs ?? RESPONSE_FLOOR_MS
  const jitter = opts.jitterMs ?? RESPONSE_JITTER_MS
  const target = floor + (jitter > 0 ? randomInt(0, jitter + 1) : 0)
  const remaining = target - (performance.now() - startedAt)
  if (remaining > 0) await sleep(remaining)
}

/**
 * Runs a request handler and holds its successful answers (status below 400) to the floor. An
 * error answer (invalid input, rate limit) is not held: it does not depend on whether an address
 * is known, and holding it would keep a connection open for nothing.
 */
export async function withResponseFloor(handler: () => Promise<Response>, opts?: { floorMs?: number; jitterMs?: number }): Promise<Response> {
  const startedAt = performance.now()
  const res = await handler()
  if (res.status < 400) await holdResponseFloor(startedAt, opts)
  return res
}
