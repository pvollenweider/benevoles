import { textsOf } from "@/i18n/testing"
import { signupProblemText } from "../signup-error-texts"
import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { registrationState } from "../registration-window"
import { frenchRefusal, refusedAnswerMessages } from "../signup-refusal-answer"
import { describeSignupFailure } from "../form-errors"
import { EMPTY_SIGNUP_FORM, validateSignup } from "../public-signup"
import { checkAnswers } from "../event-questions"
import waitlistSteps from "../../../messages/fr/signup/waitlist-steps.json"
import { duplicateSignupRefusal, fullShift } from "../signup-eligibility"

// The public sign-up addresses volunteers with « tu » (PRODUCT.md) and writes without the
// inclusive middle dot or « (e) » (#534). Separators such as « Bar · Bar nuit » are not checked.
const VOUS = /\b(vous|votre|vos)\b/i
const INCLUSIVE = /\p{L}·(e|s|es)\b|\p{L}\((e|s|es)\)/u

function expectTu(lines: (string | null)[]) {
  const texts = lines.filter((l): l is string => typeof l === "string" && l.length > 0)
  expect(texts.length).toBeGreaterThan(0)
  for (const t of texts) {
    expect(t, t).not.toMatch(VOUS)
    expect(t, t).not.toMatch(INCLUSIVE)
  }
}

const TZ = "Europe/Zurich"
const published = { publicStatus: "published", registrationsOpen: true }
const opensAt = new Date("2026-06-01T16:00:00Z")
const closesAt = new Date("2026-06-30T21:59:00Z")
const states = [
  registrationState({ ...published, registrationsOpen: false }),
  registrationState({ ...published, publicStatus: "draft" }),
  registrationState({ ...published, registrationOpensAt: opensAt }, new Date("2026-05-01T00:00:00Z")),
  registrationState({ ...published, registrationClosesAt: closesAt }, new Date("2026-07-01T00:00:00Z")),
]

describe("public sign-up copy uses « tu », without inclusive writing", () => {
  it("registration window messages", () => {
    const closed = states.map((s) => s.open ? null : frenchRefusal({ code: "window", reason: s.reason, opensAt: s.opensAt?.toISOString() ?? null, timeZone: TZ }))
    expectTu(closed)
    expect(closed[0]).toBe("Les inscriptions sont fermées pour le moment. Si tu as déjà des créneaux, ton lien personnel reste valable.")
  })

  it("role limit and reserved role messages", () => {
    const breaches = [
      { max: 2, held: 2, asked: 1 },
      { max: 2, held: 0, asked: 3 },
      { max: 2, held: 1, asked: 2 },
    ]
    expectTu(breaches.map((b) => frenchRefusal({ code: "roleLimit", role: "Loge", ...b })))
    expectTu([true, false].map((invited) => frenchRefusal({ code: "reservedRole", role: "Sécurité", invited })))
  })

  it("waitlist steps", () => {
    expectTu(Object.values(waitlistSteps))
  })

  it("sign-up failures, every kind", () => {
    const failures = [{ network: true }, { status: 400 }, { status: 409 }, { status: 429 }, { status: 500 }].map((i) => describeSignupFailure(i, textsOf("signupErrors"), textsOf("eventPage"), textsOf("workload")))
    expectTu(failures.flatMap((f) => [f.title, f.message, f.hint]))
  })

  it("form checks before sending, and the server's refusals", () => {
    const ok = { ...EMPTY_SIGNUP_FORM, firstName: "A", lastName: "B", email: "a@x.com", consent: true }
    const base = { form: ok, charterAccepted: true, requirePhone: false, ageGatedShifts: [] }
    expectTu([
      validateSignup({ ...base, charterAccepted: false }),
      validateSignup({ ...base, form: { ...ok, consent: false } }),
      validateSignup({ ...base, form: { ...ok, email: "" } }),
      validateSignup({ ...base, requirePhone: true }),
    ].map((p) => signupProblemText(p!, textsOf("signupErrors"))))
    const check = checkAnswers([{ id: "p", label: "Permis", type: "yesno", options: [], required: true }], { p: "peut-être" })
    expectTu(check.ok ? [] : refusedAnswerMessages(check.errors).map((e) => e.message))
    expectTu([String(fullShift("a", "Bar").body.error)])
  })

  it("the sign-up route's own refusals", () => {
    const codes = ["tooManyAddress", "tooMany", "unreadable", "notFound", "invalidShifts", "charter"] as const
    expectTu([...codes.map((code) => frenchRefusal({ code })), duplicateSignupRefusal().body.error])
  })

  it("the event page", () => {
    const page = readFileSync(join(process.cwd(), "src/app/[eventSlug]/EventPageClient.tsx"), "utf8")
    expect(page).not.toMatch(INCLUSIVE)
    // The organizer preview keeps « vous »: its only string is skipped, every other text tutoies.
    const volunteerText = page.replace("Aperçu indisponible. Vérifiez votre connexion et réessayez.", "").replaceAll("rendez-vous", "")
    expect(volunteerText).not.toMatch(VOUS)
  })
})
