// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Je peux dépanner » (#1927): how the choice is saved, and why it was not. Pure, reached by the
 * client card; the database side is in replacement-pool-server.ts.
 */

export type ReplacementPoolFailure = "network" | "link" | "closed" | "tooMany" | "other"

/** Which `failure` text of messages/fr/personal/replacement-pool.json to say; `status` null = no answer from the server. */
export function replacementPoolFailure(status: number | null): ReplacementPoolFailure {
  if (status === null) return "network"
  if (status === 404) return "link"
  if (status === 409) return "closed"
  if (status === 429) return "tooMany"
  return "other"
}

export type ChoiceSaver = {
  want: (value: boolean) => void
  /** The page is being left: sends at once a choice still waiting behind the request on its way. */
  leave: () => void
}

/**
 * Saves a yes/no choice one request at a time, the latest wanted value last. A failure overtaken by
 * a newer choice is not reported; the last one is, with the value the server is known to hold.
 */
export function choiceSaver(initial: boolean, send: (value: boolean) => Promise<number | null>, on: { saved: (value: boolean) => void; failed: (status: number | null, back: boolean) => void }): ChoiceSaver {
  let saved = initial
  let wanted = initial
  let running = false
  let sending = initial
  // After a request without an answer, the server may hold either value: the next choice is sent
  // even when it equals the last one known to be saved.
  let unsure = false

  async function run() {
    running = true
    for (;;) {
      const value = wanted
      sending = value
      const status = await send(value)
      const ok = status !== null && status >= 200 && status < 300
      if (ok) { saved = value; unsure = false }
      if (status === null) unsure = true
      if (wanted !== value && (wanted !== saved || unsure)) continue
      running = false
      if (ok || wanted !== value) on.saved(saved)
      else { wanted = saved; on.failed(status, saved) }
      return
    }
  }

  return {
    want(value) {
      wanted = value
      if (!running) void run()
    },
    leave() {
      if (running && wanted !== sending) void send(wanted)
    },
  }
}
