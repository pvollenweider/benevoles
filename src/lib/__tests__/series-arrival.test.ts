// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it } from "vitest"
import { seriesArrival, seriesArrivalNote } from "@/lib/series-arrival"

const reg = (id: string, startTime = "17:00", seriesId: string | null = null, recurrenceId = "rule-caisse") => ({ id, seriesId, shift: { startTime, recurrenceId } })
const offer = (registrationId: string, startTime = "17:00", ruleId = "rule-caisse") => ({ registrationId, ruleId, startTime })

describe("arriving from « Confirme : venir chaque mardi » (#1921)", () => {
  it("opens the offer of the registration the series was asked from", () => {
    expect(seriesArrival("r1", { registrations: [reg("r1")], seriesOffers: [offer("r1")] })).toEqual({ kind: "open", registrationId: "r1" })
  })

  it("opens the slot's offer on an earlier date the person already held", () => {
    const data = { registrations: [reg("r0"), reg("r1")], seriesOffers: [offer("r0")] }
    expect(seriesArrival("r1", data)).toEqual({ kind: "open", registrationId: "r0" })
  })

  it("never opens the offer of another role at the same hours", () => {
    const data = { registrations: [reg("r1", "17:00", null, "rule-caisse"), reg("r0", "17:00", null, "rule-accueil")], seriesOffers: [offer("r0", "17:00", "rule-accueil")] }
    expect(seriesArrival("r1", data)).toEqual({ kind: "gone" })
  })

  it("never opens another slot's offer", () => {
    const data = { registrations: [reg("r1", "17:00")], seriesOffers: [offer("r9", "09:00")] }
    expect(seriesArrival("r1", data)).toEqual({ kind: "gone" })
  })

  it("says the series is in place when its date already belongs to one", () => {
    const data = { registrations: [reg("r1", "17:00", "s1")], seriesOffers: [], series: [{ id: "s1" }] }
    expect(seriesArrival("r1", data)).toEqual({ kind: "in_place" })
  })

  it("says it is gone for an unknown, cancelled or past registration", () => {
    expect(seriesArrival("nope", { registrations: [reg("r1")], seriesOffers: [offer("r1")] })).toEqual({ kind: "gone" })
    expect(seriesArrival("r1", { registrations: [] })).toEqual({ kind: "gone" })
  })

  it("tells why when nothing opens, and where when it opens without focus", () => {
    expect(seriesArrivalNote({ kind: "open", registrationId: "r1" }, true)).toBeNull()
    expect(seriesArrivalNote({ kind: "open", registrationId: "r1" }, false)).toContain("ouverte plus bas")
    expect(seriesArrivalNote({ kind: "in_place" }, true)).toContain("déjà en place")
    expect(seriesArrivalNote({ kind: "gone" }, true)).toContain("n'est plus proposée")
  })
})
