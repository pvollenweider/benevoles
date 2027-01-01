import { describe, it, expect } from "vitest"
import { WAITLIST_OFFER_HOURS } from "../waitlist-copy"
import { offerDeadlineText, waitlistStateText } from "../registration-state-texts"
import steps from "../../../messages/fr/signup/waitlist-steps.json"
import { textsOf } from "@/i18n/testing"

const tStep = textsOf("waitlistSteps")
const WAITLIST_STEPS = (Object.keys(steps) as (keyof typeof steps)[]).map((step) => tStep(step, { hours: String(WAITLIST_OFFER_HOURS) }))
const t = textsOf("registrationState")

// The waitlist explained (#374): five points, always the same, and the 24 h everywhere.
describe("waitlist copy", () => {
  it("covers the five points the volunteer needs, with the offer duration", () => {
    expect(WAITLIST_STEPS).toHaveLength(5)
    expect(WAITLIST_STEPS[0]).toContain("pas encore confirmée")
    expect(WAITLIST_STEPS[1]).toContain("ordre")
    expect(WAITLIST_STEPS[2]).toContain(`${WAITLIST_OFFER_HOURS} heures`)
    expect(WAITLIST_STEPS[3]).toContain("clique sur le lien")
    // Opening the link alone accepts nothing (#1044): the page's button does.
    expect(WAITLIST_STEPS[3]).toContain("puis sur le bouton « Prendre la place »")
    expect(WAITLIST_STEPS[4]).toContain("personne suivante")
    expect(WAITLIST_STEPS[4]).toContain(`${WAITLIST_OFFER_HOURS} heures`)
  })

  it("labels a registration's state, nothing for a firm one", () => {
    expect(waitlistStateText({ status: "waiting", waitingPosition: 3 }, t)).toBe("Liste d'attente · position 3")
    expect(waitlistStateText({ status: "waiting", waitingPosition: null }, t)).toBe("Liste d'attente")
    expect(waitlistStateText({ status: "offered" }, t)).toBe("Une place t'est proposée")
    expect(waitlistStateText({ status: "active" }, t)).toBeNull()
  })

  it("words the offer deadline in the organization's time zone", () => {
    expect(offerDeadlineText("2026-07-04T10:30:00Z", "Europe/Zurich", t)).toBe("Confirme avant samedi 4 juillet à 12:30, sinon la place passe à la personne suivante.")
    expect(offerDeadlineText(null, "Europe/Zurich", t)).toBeNull()
    expect(offerDeadlineText("nope", "Europe/Zurich", t)).toBeNull()
  })
})
