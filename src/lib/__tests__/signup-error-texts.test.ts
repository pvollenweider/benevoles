import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { checkAnswers, NUMBER_ANSWER_MAX, type RefusedAnswer } from "../event-questions"
import { EMPTY_SIGNUP_FORM, validateSignup } from "../public-signup"
import { answerConditionRefusal } from "../role-answer"
import { ROSTER_CHOICE_MISSING } from "../shift-roster-text"
import { answerConditionText, answerProblemText, nativeInvalidText, signupProblemText } from "../signup-error-texts"
import { requiredPhoneRefusal } from "../signup-eligibility"
import { SIGNUP_COMMENT_MAX, SIGNUP_PHONE_MAX, tooLongSignupField } from "../signup-limits"
import { minimumAgeText } from "../utils"

// #648: the page reads its errors in the catalogue, the API keeps its French sentences. While both
// exist, they say the same.
const t = textsOf("signupErrors")

describe("the form's own check says what the server says", () => {
  it("a minimum age, for one shift and for several", () => {
    const one = [{ label: "Bar", minAge: 18 }]
    const two = [...one, { label: "L'accueil", minAge: 16 }]
    expect(signupProblemText({ code: "tooYoung", shifts: one }, t)).toBe(minimumAgeText(one))
    expect(signupProblemText({ code: "tooYoung", shifts: two }, t)).toBe(minimumAgeText(two))
  })

  it("an answer condition, with one, two or three answers accepted", () => {
    for (const answers of [["Oui"], ["Oui", "En cours"], ["A", "B", "C"]]) expect(answerConditionText("Permis {B}", answers, t)).toBe(answerConditionRefusal("Permis {B}", answers))
  })

  it("a phone or a comment too long, and a missing phone", () => {
    expect(signupProblemText({ code: "phoneTooLong", max: SIGNUP_PHONE_MAX }, t)).toBe(tooLongSignupField({ phone: "1".repeat(SIGNUP_PHONE_MAX + 1) })!.message)
    expect(signupProblemText({ code: "commentTooLong", max: SIGNUP_COMMENT_MAX }, t)).toBe(tooLongSignupField({ comment: "x".repeat(SIGNUP_COMMENT_MAX + 1) })!.message)
    expect(signupProblemText({ code: "phone" }, t)).toBe(requiredPhoneRefusal(true, " ")!.body.error)
  })

  it("the birth date asked by the minors' protection comes before the one asked by a shift", () => {
    const form = { ...EMPTY_SIGNUP_FORM, firstName: "A", lastName: "B", email: "a@b.ch", consent: true }
    const problem = validateSignup({ form, charterAccepted: true, requirePhone: false, minorsProtected: true, ageGatedShifts: [{ minAge: 16 }] as never })
    expect(problem).toEqual({ code: "birthDateMinors" })
    expect(signupProblemText(problem!, t)).toBe("Date de naissance requise : cet événement protège les moins de 18 ans (pauses et charge).")
  })
})

describe("answerProblemText", () => {
  const q = (type: "text" | "yesno" | "single" | "multiple" | "number", over: object = {}) => ({ id: "q", label: "L'info <b> {x}", type, options: ["A"], required: false, ...over })
  const refused = (question: ReturnType<typeof q>, value: unknown): RefusedAnswer => {
    const check = checkAnswers([question], { q: value } as never)
    if (check.ok) throw new Error("accepted")
    return check.errors[0]
  }

  it.each([
    ["tooLong", q("text"), "x".repeat(201)], ["yesno", q("yesno"), "peut-être"], ["unknown", q("single"), "Z"], ["unknown", q("multiple"), ["Z"]],
    ["whole", q("number"), "1,5"], ["between", q("number", { minValue: 1, maxValue: 3 }), "9"], ["atLeast", q("number", { minValue: 2 }), "1"],
    ["atMost", q("number", { maxValue: 3 }), "9"], ["atMost", q("number"), String(NUMBER_ANSWER_MAX + 1)], ["required", q("text", { required: true }), ""],
  ] as const)("%s: the same sentence as the API's", (code, question, value) => {
    const { message, problem } = refused(question, value)
    expect(problem.code).toBe(code)
    expect(answerProblemText(question.label, problem, t)).toBe(message)
  })
})

describe("nativeInvalidText", () => {
  it("the choice of visibility says the same as the card « Qui est inscrit »", () => {
    expect(nativeInvalidText({ id: "reg-visibility-name", label: "x", validity: { valueMissing: true } }, t)).toBe(ROSTER_CHOICE_MISSING)
  })
})
