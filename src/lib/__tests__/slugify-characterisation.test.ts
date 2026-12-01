// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { exportFileName } from "../data-export"
import { groupQrFileStem } from "../group-links"
import { slugify as signupSlugify } from "../signup"
import { slugify as utilsSlugify } from "../utils"

const DATE = new Date("2026-07-04T10:00:00Z")
const LONG_NAME = "Association de bénévoles du festival d'été de Saint-Légier et environs du lac"
const LONG_SLUG = "association-de-benevoles-du-festival-d-ete-de-saint-legier-et-environs-du-lac"
const a = (n: number) => "a".repeat(n)

describe("slugify implementations characterisation", () => {
  it.each([
    ["Fête d'été", "fete-d-ete"],
    ["Œuvre", "uvre"],
    ["straße", "stra-e"],
    ["İstanbul", "istanbul"],
    ["--foo--bar--", "foo-bar"],
    ["🎉 Fête 🎪", "fete"],
    [a(39), a(39)],
    [a(40), a(40)],
    ["éèêàù", "eeeau"],
  ])("agrees on %j → %j", (input, expected) => {
    expect(utilsSlugify(input)).toBe(expected)
    expect(signupSlugify(input)).toBe(expected)
    expect(groupQrFileStem("evt", input)).toBe(`evt-${expected}-qr`)
    expect(exportFileName(input, DATE, "json")).toBe(`${expected}-2026-07-04.json`)
  })

  it.each(["", "!!! --- ???", "🎉🎪✨", "\u0301\u0302\u0308"])(
    "returns empty slug for %j, with module-specific fallbacks",
    (input) => {
      expect(utilsSlugify(input)).toBe("")
      expect(signupSlugify(input)).toBe("")
      expect(groupQrFileStem("evt", input)).toBe("evt-qr")
      expect(exportFileName(input, DATE, "json")).toBe("export-2026-07-04.json")
    },
  )

  it.each([
    { input: a(41), utils: a(41), signup: a(41), qr: a(40), exp: a(41) },
    { input: a(59), utils: a(59), signup: a(59), qr: a(40), exp: a(59) },
    { input: a(60), utils: a(60), signup: a(60), qr: a(40), exp: a(60) },
    { input: a(61), utils: a(61), signup: a(60), qr: a(40), exp: a(60) },
    { input: `${a(39)} b`, utils: `${a(39)}-b`, signup: `${a(39)}-b`, qr: a(39), exp: `${a(39)}-b` },
    { input: `${a(59)} b`, utils: `${a(59)}-b`, signup: `${a(59)}-`, qr: a(40), exp: `${a(59)}-` },
    {
      input: LONG_NAME,
      utils: LONG_SLUG,
      signup: LONG_SLUG.slice(0, 60),
      qr: LONG_SLUG.slice(0, 40),
      exp: LONG_SLUG.slice(0, 60),
    },
    { input: "a^b", utils: "a-b", signup: "a-b", qr: "a-b", exp: "ab" },
  ])("diverges on boundary/diacritic edge cases", ({ input, utils, signup, qr, exp }) => {
    expect(utilsSlugify(input)).toBe(utils)
    expect(signupSlugify(input)).toBe(signup)
    expect(groupQrFileStem("evt", input)).toBe(`evt-${qr}-qr`)
    expect(exportFileName(input, DATE, "json")).toBe(`${exp}-2026-07-04.json`)
  })
})
