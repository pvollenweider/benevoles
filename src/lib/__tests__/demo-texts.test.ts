// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { demoText, demoValue } from "../../../scripts/demo-texts"

/** The demo event in English (#1981), which the captures of the English guides show. */
describe("demoText", () => {
  it("leaves the French demo as it is", () => {
    expect(demoText("Fête du village de Montvert", false)).toBe("Fête du village de Montvert")
    expect(demoText("Un texte sans traduction à signaler", false)).toBe("Un texte sans traduction à signaler")
  })

  it("translates a text and an address", () => {
    expect(demoText("Chauffeur navette", true)).toBe("Shuttle driver")
    expect(demoText("fete-du-village", true)).toBe("village-fete")
  })

  it("keeps names, codes and contact details", () => {
    for (const text of ["Élodie", "Camille Rochat", "elodie.rochat@example.org", "079 555 10 20", "09:00", "published", "après-midi"]) expect(demoText(text, true)).toBe(text)
  })

  it("stops on a French text without its English", () => {
    expect(() => demoText("Apporter une lampe de poche", true)).toThrow(/scripts\/demo-texts\.ts/)
  })
})

describe("demoValue", () => {
  it("translates what a seed writes, at any depth, and nothing that is not text", () => {
    const day = new Date("2027-01-09T00:00:00Z")
    const bytes = new Uint8Array([1, 2])
    const written = demoValue({ where: { slug: "acces" }, data: { title: "Montage", tags: ["habitué"], capacity: 4, startDate: day, hash: bytes, note: null } }, true)
    expect(written).toEqual({ where: { slug: "directions" }, data: { title: "Set-up", tags: ["regular"], capacity: 4, startDate: day, hash: bytes, note: null } })
    expect(written.data.startDate).toBe(day)
    expect(written.data.hash).toBe(bytes)
  })
})
