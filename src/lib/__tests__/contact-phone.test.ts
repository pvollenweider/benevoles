import { textsOf } from "@/i18n/testing"
import { describe, it, expect } from "vitest"
import { contactPhone, contactPhoneLines } from "../contact-phone"

describe("contactPhone", () => {
  it("prefers the phone given for the registration", () => {
    expect(contactPhone({ phone: "079 111", volunteer: { phone: "079 999" } })).toBe("079 111")
  })

  it("falls back to the profile's phone", () => {
    expect(contactPhone({ phone: null, volunteer: { phone: "079 999" } })).toBe("079 999")
    expect(contactPhone({ volunteer: { phone: "079 999" } })).toBe("079 999")
  })

  it("treats blank values as missing", () => {
    expect(contactPhone({ phone: "  ", volunteer: { phone: "079 999" } })).toBe("079 999")
    expect(contactPhone({ phone: null, volunteer: { phone: " " } })).toBeNull()
  })
})

// The number from the public form proves nothing about the person: anyone who knows a volunteer's
// email can type any number there. It still shows first (#298), but never unlabelled.
describe("contactPhoneLines", () => {
  it("flags a sign-up number that differs from the profile's, and shows both", () => {
    expect(contactPhoneLines({ phone: "079 111 22 33", source: "public_form", volunteer: { phone: "079 222 33 44" } })).toEqual([
      { phone: "079 111 22 33", note: "signup" },
      { phone: "079 222 33 44", note: "profile" },
    ])
  })

  it("flags a sign-up number when the profile has none to compare with", () => {
    expect(contactPhoneLines({ phone: "079 111 22 33", source: "public_form", volunteer: { phone: null } })).toEqual([
      { phone: "079 111 22 33", note: "signup" },
    ])
  })

  it("leaves a sign-up number unflagged when the profile holds the same one, in any format", () => {
    expect(contactPhoneLines({ phone: "+41 79 111 22 33", source: "public_form", volunteer: { phone: "079 111 22 33" } })).toEqual([
      { phone: "+41 79 111 22 33", note: null },
    ])
  })

  // A comparison on the last digits only would let a foreign number with the same tail pass as the
  // profile's own and lose its « non vérifié » note.
  it("still flags a number that only shares its last digits with the profile's", () => {
    for (const typed of ["+33 7 91 11 22 33", "+49 79 111 22 33", "079 111 22 330", "79 111 22 33"]) {
      expect(contactPhoneLines({ phone: typed, source: "public_form", volunteer: { phone: "079 111 22 33" } })[0].note).toBe("signup")
    }
  })

  it("treats « 0041 », « +41 » and « 0 » spellings of one number as equal", () => {
    for (const typed of ["0041 79 111 22 33", "+41791112233", "079-111-22-33"]) {
      expect(contactPhoneLines({ phone: typed, source: "public_form", volunteer: { phone: "079 111 22 33" } })[0].note).toBeNull()
    }
  })

  it("keeps the number first: the first line is what contactPhone returns", () => {
    const reg = { phone: " 079 111 22 33 ", source: "public_form", volunteer: { phone: "079 222 33 44" } }
    expect(contactPhoneLines(reg)[0].phone).toBe(contactPhone(reg))
  })

  it("does not flag a number an organiser typed", () => {
    expect(contactPhoneLines({ phone: "079 111 22 33", source: "admin_manual", volunteer: { phone: "079 222 33 44" } })).toEqual([
      { phone: "079 111 22 33", note: null },
    ])
  })

  it("shows the profile's own number without a note when nothing was given for the registration", () => {
    expect(contactPhoneLines({ phone: null, source: "public_form", volunteer: { phone: "079 222 33 44" } })).toEqual([
      { phone: "079 222 33 44", note: null },
    ])
  })

  it("returns nothing when there is no number, and treats blanks as missing", () => {
    expect(contactPhoneLines({ phone: "  ", volunteer: { phone: " " } })).toEqual([])
    expect(contactPhoneLines({ volunteer: { phone: null } })).toEqual([])
  })

  it("flags a sign-up number whose source is unknown rather than trusting it", () => {
    expect(contactPhoneLines({ phone: "079 111 22 33", volunteer: { phone: null } })[0].note).toBe("signup")
  })

  it("says « non vérifié » in words", () => {
    expect(textsOf("registrationList")("phoneNotes.signup")).toBe("Numéro indiqué lors de l\u2019inscription (non vérifié)")
  })
})
