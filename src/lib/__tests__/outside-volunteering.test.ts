import { describe, expect, it } from "vitest"
import { outsideVolunteeringMessage } from "../outside-volunteering"
import { manualAddManyAnnouncement } from "../registrations-list"

const shift = { roleName: "Caisse", label: "Caisse", date: "2027-01-04", startTime: "09:00", endTime: "12:00" }

describe("outsideVolunteeringMessage (#1929)", () => {
  it("says what was done, in the singular and the plural", () => {
    expect(outsideVolunteeringMessage(true, 1, 1)).toBe("1 inscription marquée hors bénévolat.")
    expect(outsideVolunteeringMessage(true, 2, 2)).toBe("2 inscriptions marquées hors bénévolat.")
    expect(outsideVolunteeringMessage(false, 2, 2)).toBe("2 inscriptions comptées comme bénévolat.")
  })
  it("says how many were left alone, and what to do", () => {
    expect(outsideVolunteeringMessage(true, 3, 2)).toBe("2 inscriptions marquées hors bénévolat. 1 autre inscription non modifiée. Rechargez la page pour voir son état actuel.")
    expect(outsideVolunteeringMessage(false, 1, 0)).toContain("Rien n'a changé : cette inscription")
    expect(outsideVolunteeringMessage(false, 2, 0)).toContain("Rien n'a changé : ces inscriptions")
  })
})

describe("the announcement after a manual addition (#1929)", () => {
  it("ends with the marker when the places are outside volunteering, for one or several shifts", () => {
    expect(manualAddManyAnnouncement("Léa Fontaine", [shift])).not.toContain("bénévolat")
    expect(manualAddManyAnnouncement("Léa Fontaine", [shift], true)).toMatch(/ Hors bénévolat\.$/)
    expect(manualAddManyAnnouncement("Léa Fontaine", [shift, { ...shift, date: "2027-01-05" }], true)).toMatch(/ Hors bénévolat\.$/)
  })
})
