// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// #1531: text written by someone else (a bounce message, an organiser's description, a pasted
// link) must not keep the server or the page busy for seconds. Each of these inputs took between
// 3 and 25 seconds before the fix; the limit below is far above what they take now (a few
// milliseconds) and far below what they took.
import { describe, expect, it } from "vitest"
import { addressOfFinalRecipient, firstAngleBracketed, originalMessageIdFromHeaders } from "../bounce-dsn"
import { COORDINATES_INPUT_MAX, parseCoordinates } from "../map-link"
import { PREVIEW_SOURCE_MAX, previewText } from "../event-share"

const N = 100_000
const LIMIT_MS = 1000
function timed<T>(fn: () => T): { value: T; ms: number } {
  const start = performance.now()
  const value = fn()
  return { value, ms: performance.now() - start }
}

describe("a bounce message built to be slow", () => {
  const open = "<".repeat(N)

  it("reads the final recipient of a value made of « < » at once", () => {
    for (const value of [open, `rfc822;${open}`]) {
      const { value: address, ms } = timed(() => addressOfFinalRecipient(value))
      expect(address).toBeNull()
      expect(ms).toBeLessThan(LIMIT_MS)
    }
  })

  it("reads the Message-ID of a header made of « < » at once", () => {
    const { value: id, ms } = timed(() => originalMessageIdFromHeaders(`message-id:${open}`))
    expect(id).toBe(open)
    expect(ms).toBeLessThan(LIMIT_MS)
  })

  it("still finds the first non-empty bracketed part", () => {
    expect(firstAngleBracketed("Jane <jane.martin@example.org> (work)")).toBe("jane.martin@example.org")
    expect(firstAngleBracketed("Jane <jane.martin@example.org>", true)).toBe("<jane.martin@example.org>")
    expect(firstAngleBracketed("<> then <abc@example.org>")).toBe("abc@example.org")
    expect(firstAngleBracketed("<<abc@example.org>")).toBe("<abc@example.org")
    expect(firstAngleBracketed("no bracket")).toBeNull()
    expect(firstAngleBracketed("<never closed")).toBeNull()
    expect(firstAngleBracketed("<>")).toBeNull()
    expect(addressOfFinalRecipient("rfc822; <luc.bernard@example.org>")).toBe("luc.bernard@example.org")
    expect(originalMessageIdFromHeaders("Message-ID: <abc123@mail.example.org>\nSubject: x\n\nbody")).toBe("<abc123@mail.example.org>")
  })
})

describe("coordinates pasted to be slow", () => {
  it("refuses a text longer than a map link at once", () => {
    const { value, ms } = timed(() => parseCoordinates(`1${" ".repeat(N)}x`))
    expect(value).toBeNull()
    expect(ms).toBeLessThan(LIMIT_MS)
  })

  it("still reads a long map link, and a pair at the length limit", () => {
    const link = `https://www.openstreetmap.org/?mlat=46.2044&mlon=6.1432&note=${"a".repeat(500)}#map=15/46.2044/6.1432`
    expect(parseCoordinates(link)).toEqual({ latitude: 46.2044, longitude: 6.1432 })
    expect(parseCoordinates(`46.2044,${" ".repeat(COORDINATES_INPUT_MAX - 20)}6.1432`)).toEqual({ latitude: 46.2044, longitude: 6.1432 })
  })
})

describe("a description written to be slow", () => {
  it.each([
    ["empty lines", "\n".repeat(N)],
    ["opening brackets", "[".repeat(N)],
    ["image marks", "![".repeat(N / 2)],
    ["opening tags", "<".repeat(N)],
    ["indented lines", "\n \t".repeat(N / 3)],
    ["unclosed links", "[a](".repeat(N / 4)],
    ["backticks", "`".repeat(N)],
  ])("writes the preview of %s at once", (_name, text) => {
    const { value, ms } = timed(() => previewText(text))
    expect(value.length).toBeLessThanOrEqual(200)
    expect(ms).toBeLessThan(LIMIT_MS)
  })

  it("reads the start of a long text only, which is all a preview shows", () => {
    const start = "Venez nombreux à la **fête du village** de Confignon, samedi dès 10 h."
    expect(previewText(`${start}\n\n${"Détail du programme. ".repeat(2000)}`)).toMatch(/^Venez nombreux à la fête du village de Confignon, samedi dès 10 h\. Détail du programme\./)
    // A text that is all markup at its start still gives what follows, within the part read.
    expect(previewText(`${"\n".repeat(PREVIEW_SOURCE_MAX - 100)}Bienvenue à tous.`)).toBe("Bienvenue à tous.")
  })
})
