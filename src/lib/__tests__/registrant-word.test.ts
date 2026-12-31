// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"
import { orgHomeInvite, orgHomeTitle, placesLeft, registrantForms, registrantWordOf, wantedOn } from "../registrant-word"
import { REGISTRANT_WORDS } from "../statuses"
import { textsOf } from "@/i18n/testing"
import { rosterSentence } from "../shift-roster-sentence"
import { eventShareDescription, orgHomeDescription } from "../event-share"
import { embedFrameTitle, embedSnippet } from "../embed"
import { memberInvitePayload, type MemberInviteEmailData } from "../notification-helpers"
import { renderMemberInvite } from "../notifications/templates/member-invite"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/env", () => ({ env: {} }))

// The organisation's word for the people who sign up (#1919).

const event = { title: "Fête", description: null, startDate: new Date("2026-06-01T00:00:00Z"), endDate: new Date("2026-06-01T00:00:00Z"), organizationName: "Le Club" }

/** Every sentence that follows the word. */
const everySentence = (word: "benevole" | "membre") => [
  registrantForms(word).one, registrantForms(word).many, orgHomeTitle(word), textsOf("signupForm")("consent", { word }), wantedOn(word, "le 1er juin"),
  textsOf("signupFields")("visibility.anonymous", { word }), textsOf("signupFields")("visibility.minor", { word }), textsOf("eventPage")("roster.explain", { word }),
  textsOf("shiftRoster")("othersAlone", { count: 1, word }), textsOf("shiftRoster")("othersAfterNames", { count: 3, word }), rosterSentence({ names: ["Aline M."], othersCount: 2 }, "printed", false, word, textsOf("eventSchedule")),
  eventShareDescription({ ...event, registrantWord: word }), eventShareDescription({ ...event, description: "Une belle fête.", registrantWord: word }), orgHomeDescription("Le Club", word),
  embedFrameTitle("Fête", word), embedSnippet({ url: "https://x.test/fete", eventTitle: "Fête", frameId: "f", word }),
  textsOf("shiftSwaps")("offers.title", { word }), textsOf("teamNotes")("hint.unsigned", { word, days: "90", length: "0", max: "500" }),
]

describe("registrantWordOf", () => {
  it("keeps the two words and falls back to « bénévole »", () => {
    expect(REGISTRANT_WORDS.map(registrantWordOf)).toEqual(["benevole", "membre"])
    for (const v of [null, undefined, "", "volontaire"]) expect(registrantWordOf(v)).toBe("benevole")
  })
})

describe("sentences that follow the word", () => {
  it("never say « bénévole » for « membre »", () => {
    for (const s of everySentence("membre")) expect(s).not.toMatch(/b[ée]n[ée]vol/i)
  })

  it.each(["benevole", "membre"] as const)("are recorded in full (%s)", (word) => {
    expect(everySentence(word)).toMatchSnapshot()
  })

  it("keep today's sentences for « bénévole »", () => {
    expect(textsOf("signupForm")("consent", { word: "benevole" })).toBe("J'accepte que l'association qui organise cet événement utilise mes données pour gérer ses bénévoles, pour cet événement et les suivants.")
    expect(textsOf("signupFields")("visibility.anonymous", { word: "benevole" })).toBe("Bénévole anonyme")
    expect(textsOf("signupFields")("visibility.anonymous", { word: "membre" })).toBe("Membre anonyme")
    expect(textsOf("shiftRoster")("othersAlone", { count: 1, word: "benevole" })).toBe("1 autre bénévole, sans nom affiché")
    expect(eventShareDescription(event)).toContain("Le Club cherche des bénévoles pour Fête, ")
    expect(orgHomeDescription("Le Club")).toMatch(/^Le Club cherche des bénévoles : /)
    expect(embedFrameTitle("Fête")).toBe("Inscription bénévoles – Fête")
    expect(orgHomeTitle("benevole")).toBe("Bénévoles")
  })

  it("don't read as a membership drive for « membre »", () => {
    expect(orgHomeDescription("Le Club", "membre")).toMatch(/^Le Club cherche du monde : /)
  })
})

// The kind of event (#2049): an activity looks for nobody, whatever the organisation's word.
describe("an activity, shared or listed", () => {
  const yoga = { ...event, title: "Yoga du mardi", kind: "activite" }
  it.each(["benevole", "membre"] as const)("says its own sentences (%s)", (registrantWord) => {
    expect(eventShareDescription({ ...yoga, registrantWord })).toBe("Yoga du mardi, le 1er juin 2026, avec Le Club. Choisissez vos créneaux et inscrivez-vous en ligne, sans créer de compte.")
    expect(eventShareDescription({ ...yoga, registrantWord, description: "Pour bien commencer." })).toBe("Pour bien commencer. Rendez-vous le 1er juin 2026.")
    expect(orgHomeDescription("Le Club", registrantWord, "activite")).toBe("Le Club : choisissez vos activités et inscrivez-vous en ligne, sans créer de compte.")
    expect(orgHomeTitle(registrantWord, "activite")).toBe("Nos activités")
    expect(embedFrameTitle("Yoga", registrantWord, "activite")).toBe("Inscription – Yoga")
    expect(embedSnippet({ url: "https://x.test/yoga", eventTitle: "Yoga", frameId: "f", word: registrantWord, kind: "activite" })).toContain('title="Inscription – Yoga"')
  })

  it("invites and counts its places in its own words", () => {
    expect([orgHomeInvite("activite"), placesLeft(1, "activite"), placesLeft(3, "activite")]).toEqual(["Inscrivez-vous à nos activités", "1 place disponible", "3 places disponibles"])
    for (const kind of [undefined, "benevolat"]) {
      expect([orgHomeInvite(kind), placesLeft(1, kind), placesLeft(3, kind)]).toEqual(["Inscrivez-vous pour aider lors de nos événements", "1 place à pourvoir", "3 places à pourvoir"])
    }
  })
})

describe("member invitation email", () => {
  const data: MemberInviteEmailData = { to: "m@example.org", memberName: "Mia", organizationName: "Le Club", registrantWord: "membre", eventKind: "benevolat", eventTitle: "Fête", eventDate: "lundi 1er juin", eventLocation: null, orgSlug: "club", eventSlug: "fete", message: null, token: "t" }
  const all = (d: MemberInviteEmailData) => { const m = renderMemberInvite(memberInvitePayload(d)); return `${m.subject}\n${m.text}\n${m.html}` }

  it("follows the word set when the email was created", () => {
    expect(all(data)).not.toMatch(/bénévol/i)
    expect(all(data)).toContain("On a besoin de toi pour")
    expect(all({ ...data, registrantWord: "benevole" })).toContain("On a besoin de bénévoles géniaux comme toi pour")
  })

  it("an email queued before the setting existed keeps « bénévole »", () => {
    const payload = memberInvitePayload(data)
    delete (payload.data as Record<string, unknown>).registrantWord
    expect(renderMemberInvite(payload).text).toContain("bénévoles géniaux")
  })
})
