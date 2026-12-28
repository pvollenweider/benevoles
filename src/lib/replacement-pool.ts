// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Je peux dépanner » (#1927): the words of the choice and how it is saved. Pure, reached by the
 * client card; the database side is in replacement-pool-server.ts.
 */

export const REPLACEMENT_POOL_LABEL = "Je peux dépanner : l'organisation peut m'écrire quand une place se libère."
export const REPLACEMENT_POOL_HINT = "Je peux changer d'avis à tout moment."

export function replacementPoolDone(joined: boolean): string {
  return joined ? "C'est noté : l'organisation peut t'écrire quand une place se libère." : "C'est noté : l'organisation ne t'écrira plus pour dépanner."
}

/** What to say when the choice was not saved; `status` null = no answer from the server. */
export function replacementPoolFailure(status: number | null): string {
  if (status === null) return "Connexion impossible : ton choix n'est peut-être pas enregistré. Vérifie ta connexion et réessaie."
  if (status === 404) return "Ce lien ne fonctionne plus : ton choix n'a pas été enregistré. Demande un nouveau lien à l'organisation."
  if (status === 409) return "Ce choix n'est plus proposé pour cet événement."
  if (status === 429) return "Trop de changements d'un coup : ton choix n'a pas été enregistré. Réessaie dans une heure."
  return "Ton choix n'a pas été enregistré. Réessaie."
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
