// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"
import { textsOf } from "@/i18n/testing"
import { choiceSaver, replacementPoolFailure } from "@/lib/replacement-pool"

/** « Je peux dépanner » (#1927): the approved words, and one request at a time with the last choice winning. */

const settle = () => new Promise((r) => setTimeout(r, 0))

function harness(initial: boolean) {
  const answers: ((status: number | null) => void)[] = []
  const send = vi.fn<(value: boolean) => Promise<number | null>>(() => new Promise((r) => answers.push(r)))
  const saved = vi.fn()
  const failed = vi.fn()
  const saver = choiceSaver(initial, send, { saved, failed })
  return { saver, send, saved, failed, answer: async (status: number | null) => { answers.shift()!(status); await settle() } }
}

describe("the words", () => {
  const t = textsOf("replacementPool")
  const failure = (status: number | null) => t(`failure.${replacementPoolFailure(status)}`)
  it("are the approved ones", () => {
    expect(`${t("label")} ${t("hint")}`).toBe("Je peux dépanner : je veux bien recevoir un email quand une place se libère. Je peux changer d'avis à tout moment.")
  })

  it("never tell someone to retry with a link that is gone, nor claim a lost answer saved nothing", () => {
    expect(failure(404)).toContain("nouveau lien")
    expect(failure(404)).not.toContain("Réessaie")
    expect(failure(null)).toContain("peut-être")
    for (const s of [429, 500]) expect(failure(s)).toContain("n'a pas été enregistré")
  })
})

describe("choiceSaver", () => {
  it("sends the choice and reports it once saved", async () => {
    const h = harness(false)
    h.saver.want(true)
    expect(h.send).toHaveBeenCalledWith(true)
    expect(h.saved).not.toHaveBeenCalled()
    await h.answer(200)
    expect(h.saved).toHaveBeenCalledExactlyOnceWith(true)
  })

  it("sends a change made meanwhile after the first, never two at once, and reports the last only", async () => {
    const h = harness(false)
    h.saver.want(true)
    h.saver.want(false)
    expect(h.send).toHaveBeenCalledTimes(1)
    await h.answer(200)
    expect(h.send.mock.calls).toEqual([[true], [false]])
    expect(h.saved).not.toHaveBeenCalled()
    await h.answer(200)
    expect(h.saved).toHaveBeenCalledExactlyOnceWith(false)
  })

  it("goes back to the saved value on a refusal", async () => {
    const h = harness(true)
    h.saver.want(false)
    await h.answer(500)
    expect(h.failed).toHaveBeenCalledExactlyOnceWith(500, true)
    h.saver.want(false)
    expect(h.send).toHaveBeenCalledTimes(2)
  })

  it("sends a choice still waiting when the page is left, and nothing when none is", async () => {
    const h = harness(false)
    h.saver.leave()
    h.saver.want(true)
    h.saver.leave()
    expect(h.send).toHaveBeenCalledTimes(1)
    h.saver.want(false)
    h.saver.leave()
    expect(h.send.mock.calls).toEqual([[true], [false]])
  })

  it("takes the agreement back even when the answer of the request before it was lost", async () => {
    const h = harness(false)
    h.saver.want(true)
    h.saver.want(false)
    await h.answer(null)
    expect(h.send.mock.calls).toEqual([[true], [false]])
    await h.answer(200)
    expect(h.saved).toHaveBeenCalledExactlyOnceWith(false)
    expect(h.failed).not.toHaveBeenCalled()
  })
})
