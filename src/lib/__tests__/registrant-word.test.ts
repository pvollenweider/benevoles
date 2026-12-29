// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, vi } from "vitest"
import { lookingFor, orgHomeTitle, registrantForms, registrantWordOf, wantedOn } from "../registrant-word"
import { REGISTRANT_WORDS } from "../statuses"
import { textsOf } from "@/i18n/testing"
import { rosterSentence } from "../shift-roster-sentence"
import { eventShareDescription, orgHomeDescription } from "../event-share"
import { embedFrameTitle, embedSnippet } from "../embed"
import { swapsOffersTitle } from "../shift-swap-text"
import { memberInvitePayload, type MemberInviteEmailData } from "../notification-helpers"
import { renderMemberInvite } from "../notifications/templates/member-invite"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/env", () => ({ env: {} }))

// The organisation's word for the people who sign up (#1919).

const event = { title: "Fête", description: null, startDate: new Date("2026-06-01T00:00:00Z"), endDate: new Date("2026-06-01T00:00:00Z"), organizationName: "Le Club" }

/** Every sentence that follows the word. */
const everySentence = (word: "benevole" | "membre") => [
  registrantForms(word).one, registrantForms(word).many, orgHomeTitle(word), textsOf("signupForm")("consent", { word }), lookingFor(word), wantedOn(word, "le 1 juin"),
  textsOf("signupFields")("visibility.anonymous", { word }), textsOf("signupFields")("visibility.minor", { word }), textsOf("eventPage")("roster.explain", { word }),
  textsOf("shiftRoster")("othersAlone", { count: 1, word }), textsOf("shiftRoster")("othersAfterNames", { count: 3, word }), rosterSentence({ names: ["Aline M."], othersCount: 2 }, "printed", false, word, textsOf("eventSchedule")),
  eventShareDescription({ ...event, registrantWord: word }), eventShareDescription({ ...event, description: "Une belle fête.", registrantWord: word }), orgHomeDescription("Le Club", word),
  embedFrameTitle("Fête", word), embedSnippet({ url: "https://x.test/fete", eventTitle: "Fête", frameId: "f", word }),
  swapsOffersTitle(word), textsOf("teamNotes")("hint.unsigned", { word, days: "90", length: "0", max: "500" }),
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

describe("member invitation email", () => {
  const data: MemberInviteEmailData = { to: "m@example.org", memberName: "Mia", organizationName: "Le Club", registrantWord: "membre", eventTitle: "Fête", eventDate: "lundi 1 juin", eventLocation: null, orgSlug: "club", eventSlug: "fete", message: null, token: "t" }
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
