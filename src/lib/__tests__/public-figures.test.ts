// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { PUBLIC_FIGURE_METRICS, figuresDate, formatFigure, publicFigures } from "../public-figures"

const NOW = { organizationsActive: 293, eventsPublished: 269, peopleRegistered: 4_321 }

describe("publicFigures", () => {
  it("returns the five figures, in reading order, from the platform counters and the current counts", () => {
    const rows = publicFigures(
      [
        { metric: "registrations", value: BigInt(9078) },
        { metric: "organizations", value: BigInt(310) },
        { metric: "shifts", value: 39179 },
        { metric: "events", value: BigInt(483) },
      ],
      NOW,
    )
    expect(rows.map((r) => r.key)).toEqual([...PUBLIC_FIGURE_METRICS, "people"])
    expect(rows.map((r) => r.value)).toEqual([310, 483, 39179, 9078, 4321])
  })

  it("counts a missing counter as 0 and ignores the metrics it does not show", () => {
    const rows = publicFigures([{ metric: "members", value: BigInt(5043) }, { metric: "member_invites", value: BigInt(1283) }], { ...NOW, peopleRegistered: 0 })
    expect(rows.map((r) => r.value)).toEqual([0, 0, 0, 0, 0])
  })

  it("puts two of them in perspective with what is there now", () => {
    const rows = publicFigures([], NOW)
    expect(rows[0].note).toBe("293 sont actives aujourd'hui")
    expect(rows[1].note).toBe("269 sont publiés aujourd'hui")
  })

  it("agrees the verb when there is a single one", () => {
    const rows = publicFigures([], { organizationsActive: 1, eventsPublished: 1, peopleRegistered: 0 })
    expect(rows[0].note).toBe("1 est active aujourd'hui")
    expect(rows[1].note).toBe("1 est publié aujourd'hui")
  })

  it("says what a registration is, and counts the people apart", () => {
    const rows = publicFigures([], NOW)
    const registrations = rows.find((r) => r.key === "registrations")!
    const people = rows.find((r) => r.key === "people")!
    expect(registrations.label).toBe("inscriptions à des créneaux")
    expect(registrations.note).toBe("une par créneau choisi")
    expect(people.label).toBe("personnes inscrites")
    expect(people.note).toBe("à des créneaux")
  })

  it("exposes nothing per organisation or per person: only keys, totals, labels and notes", () => {
    for (const r of publicFigures([], NOW)) expect(Object.keys(r).sort()).toEqual(["key", "label", "note", "value"])
  })
})

describe("formatFigure", () => {
  it("separates the thousands the French way and leaves small numbers alone", () => {
    // U+202F, the narrow no-break space of fr-FR.
    expect(formatFigure(39179)).toBe("39 179")
    expect(formatFigure(310)).toBe("310")
    expect(formatFigure(0)).toBe("0")
  })
})

describe("figuresDate", () => {
  it("writes the day in French, in the Zurich time zone", () => {
    expect(figuresDate(new Date("2026-12-02T10:00:00Z"))).toBe("2 décembre 2026")
    // 23:30 UTC on the 2nd is already the 3rd in Zurich (UTC+1 in December).
    expect(figuresDate(new Date("2026-12-02T23:30:00Z"))).toBe("3 décembre 2026")
  })
})
