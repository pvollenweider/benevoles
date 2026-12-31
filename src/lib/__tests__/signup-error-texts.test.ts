import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { EMPTY_SIGNUP_FORM, validateSignup } from "../public-signup"
import { nativeInvalidText, signupProblemText } from "../signup-error-texts"

const t = textsOf("signupErrors")

describe("the form's own check", () => {
  it("the birth date asked by the minors' protection comes before the one asked by a shift", () => {
    const form = { ...EMPTY_SIGNUP_FORM, firstName: "A", lastName: "B", email: "a@b.ch", consent: true }
    const problem = validateSignup({ form, charterAccepted: true, requirePhone: false, minorsProtected: true, ageGatedShifts: [{ minAge: 16 }] as never })
    expect(problem).toEqual({ code: "birthDateMinors" })
    expect(signupProblemText(problem!, t)).toBe("Date de naissance requise : cet événement protège les moins de 18 ans (pauses et charge).")
  })
})

describe("nativeInvalidText", () => {
  it("the choice of visibility says the same as the card « Qui est inscrit »", () => {
    expect(nativeInvalidText({ id: "reg-visibility-name", label: "x", validity: { valueMissing: true } }, t)).toBe(textsOf("shiftRoster")("error.choice"))
  })
})
