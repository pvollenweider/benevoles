import { describe, expect, it } from "vitest"
import { textsOf } from "@/i18n/testing"
import { checkAnswers } from "../event-questions"
import { describeSignupFailure } from "../form-errors"
import { roleLimitMessage } from "../role-limit"
import { refusalSentences } from "../signup-error-texts"
import {
  answersRefusal, busySignupRefusal, duplicateSignupRefusal, fullShift, minimumAgeRefusal, notOpenYetRefusal, overlapWithExisting, pastShiftRefusal,
  registrationWindowRefusal, requiredPhoneRefusal, reservedRoleRefusal, selectionOverlapRefusal, staleLinkRefusal, unreadableFieldRefusal, type SignupRefusal,
} from "../signup-eligibility"
import { shiftShareStartedRefusal } from "../shift-share-links"
import { orgTimeZone } from "../time-zone"
import type { SignupRefusalReason } from "../signup-refusal"
import { WORKLOAD_PRIVATE_REFUSAL } from "../workload-policy"

// #648: a refusal goes out as a French sentence and as a code with its values. The page says the
// code's text: in French, the very same sentence.
const t = textsOf("signupErrors")
const tPage = textsOf("eventPage")
const tWorkload = textsOf("workload")
const LABEL = `L'accueil <b> {x} "nord"`
const said = (r: SignupRefusal) => refusalSentences(r.body.refusal, t, tPage, tWorkload)?.join(" ")
const shift = (o: object = {}) => ({ label: LABEL, date: "2030-06-01", startTime: "10:00", endTime: "12:00", minAge: 18, ...o })
const organization = { timeZone: "Europe/Zurich" }
const role = (invite: object | null) => reservedRoleRefusal({ shifts: [{ roleName: LABEL }], reserved: new Map([[LABEL, ["vip"]]]), email: "a@b.ch", loadInvite: async () => invite as never })

describe("the page says what the server refused", () => {
  const cases: [string, () => SignupRefusal | null | Promise<SignupRefusal | null>][] = [
    ["not open yet", () => registrationWindowRefusal({ registrationOpensAt: "2099-06-01T16:30:00Z", organization })],
    ["not open yet, without a time zone", () => registrationWindowRefusal({ registrationOpensAt: "2099-06-01T16:30:00Z", organization: {} })],
    ["ended", () => registrationWindowRefusal({ registrationClosesAt: "2020-06-01T16:30:00Z", organization })],
    ["closed", () => registrationWindowRefusal({ registrationsOpen: false, organization })],
    ["phone", () => requiredPhoneRefusal(true, "")],
    ["full", () => fullShift("s1", LABEL)],
    ["over", () => pastShiftRefusal([shift({ date: "2020-06-01" })], new Date(), "Europe/Zurich")],
    ["started", () => shiftShareStartedRefusal(LABEL)],
    ["beyond the rolling window", () => notOpenYetRefusal(LABEL, "2030-06-08")],
    ["two chosen shifts overlap", () => selectionOverlapRefusal([shift(), shift({ label: "Bar" })])],
    ["overlaps a held shift", () => overlapWithExisting(LABEL)],
    ["overlaps a shift that must not be named", () => overlapWithExisting(null)],
    ["reserved role, no invitation", () => role(null)],
    ["reserved role, invited", () => role({ volunteer: { email: "a@b.ch", tags: [], active: true } })],
    ["birth date missing", () => minimumAgeRefusal([shift(), shift({ label: "Bar", minAge: 16 })], undefined)],
    ["too young", () => minimumAgeRefusal([shift()], "2020-01-01")],
    ["duplicate", duplicateSignupRefusal], ["replaced link", staleLinkRefusal], ["busy", busySignupRefusal],
    ["email the browser let through", () => unreadableFieldRefusal([["phone"], ["email"]])],
    ["birth date", () => unreadableFieldRefusal([["birthDate"]])],
    ["another field", () => unreadableFieldRefusal([["shiftIds", 0]])],
    ["refused answers", () => answersRefusal(checkAnswers([{ id: "a", label: LABEL, type: "text", options: [], required: true }, { id: "b", label: "Âge", type: "number", options: [], required: false }], { b: "1,5" }))],
  ]
  it.each(cases)("%s", async (_, refuse) => {
    const refusal = await refuse()
    expect(refusal!.body.refusal).toBeDefined()
    expect(said(refusal!)).toBe(refusal!.body.error)
  })

  it.each([[2, 2, 1], [1, 1, 1], [2, 0, 4], [1, 0, 2], [3, 1, 3]])("a role limit: %i at most, %i held, %i asked", (max, held, asked) => {
    expect(refusalSentences({ code: "roleLimit", role: LABEL, max, held, asked }, t, tPage, tWorkload)).toEqual([roleLimitMessage({ roleName: LABEL, max, held, asked })])
  })
})

describe("answer conditions", () => {
  it("one sentence per refused shift, in order, also when the question is gone", () => {
    expect(refusalSentences({ code: "conditions", conditions: [{ question: "Permis", answers: ["Oui"] }, { question: null }] }, t, tPage, tWorkload)).toEqual([
      "Ce poste est réservé aux personnes qui répondent Oui à « Permis ».", "Ce poste est réservé selon la réponse à une question qui n’est plus disponible.",
    ])
  })
})

describe("what goes out with the sentence", () => {
  it("never names the held shift that must stay unnamed (#1145)", () => {
    expect(overlapWithExisting(null).body.refusal).toEqual({ code: "overlapHeld", shift: null })
  })

  it("a duplicate and a replaced link carry nothing but their code (AUTHZ-01)", () => {
    expect(duplicateSignupRefusal().body.refusal).toEqual({ code: "duplicate" })
    expect(staleLinkRefusal().body.refusal).toEqual({ code: "staleLink" })
  })

  it("the time zone is the one of the sentence", () => {
    expect(registrationWindowRefusal({ registrationsOpen: false, organization: {} })!.body.refusal).toMatchObject({ timeZone: orgTimeZone({}) })
  })
})

describe("describeSignupFailure", () => {
  const describe_ = (body: object, status = 409) => describeSignupFailure({ status, body }, t, tPage, tWorkload)

  it("says the code's text, not marked as French", () => {
    expect(describe_({ error: "Autre phrase.", refusal: { code: "busy" }, busy: true })).toMatchObject({ kind: "busy", message: busySignupRefusal().body.error })
    expect(describe_({ error: "Autre phrase.", refusal: { code: "busy" } }).french).toBeUndefined()
  })

  it("says a workload refusal with the page's text", () => {
    expect(describe_({ error: "Autre phrase.", code: "workload", refusal: { code: "workload", reason: "private" } }).message).toBe(WORKLOAD_PRIVATE_REFUSAL)
  })

  it("falls back to the server's sentence, marked as French, for an unknown or absent code", () => {
    for (const refusal of [undefined, { code: "plus-tard" } as unknown as SignupRefusalReason]) expect(describe_({ error: "Une phrase.", refusal })).toMatchObject({ kind: "conflict", message: "Une phrase.", french: true })
  })

  it("a text of the page is never marked as French", () => {
    expect(describe_({}).french).toBeUndefined()
    expect(describeSignupFailure({ network: true }, t, tPage, tWorkload).french).toBeUndefined()
  })
})
