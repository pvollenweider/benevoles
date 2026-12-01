import { describe, it, expect } from "vitest"
import { memberEditBody } from "../member-edit-body"

const form = {
  firstName: " Aline ", lastName: " Favre ", email: " aline@example.org ", phone: " +41 79 000 10 01 ", tags: ["bar"], notes: "Vient à vélo",
  active: true, availabilityPeriods: ["morning" as const], availabilityNote: " pas le dimanche ",
}

// #1561: an emptied phone or note was sent as `undefined`, dropped by JSON.stringify, and kept.
describe("memberEditBody", () => {
  it("trims what is filled", () => {
    expect(memberEditBody(form)).toEqual({
      firstName: "Aline", lastName: "Favre", email: "aline@example.org", phone: "+41 79 000 10 01", tags: ["bar"], notes: "Vient à vélo",
      active: true, availabilityPeriods: ["morning"], availabilityNote: "pas le dimanche",
    })
  })

  it("sends an emptied phone and emptied notes as null, so the request carries them", () => {
    const body = memberEditBody({ ...form, phone: "  ", notes: "" })
    expect(body.phone).toBeNull()
    expect(body.notes).toBeNull()
    expect(JSON.parse(JSON.stringify(body))).toMatchObject({ phone: null, notes: null })
  })

  it("still leaves an emptied email out: clearing an address is not done from this form", () => {
    expect(JSON.parse(JSON.stringify(memberEditBody({ ...form, email: " " })))).not.toHaveProperty("email")
  })
})
