/**
 * @vitest-environment jsdom
 */
// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ReactElement } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import EmailLinkPage from "@/components/public/EmailLinkPage"
import { OrgUnavailableText } from "@/components/public/OrgUnavailableNotice"
import ReplacementCallPage from "@/components/public/ReplacementCallPage"
import ShiftDeclineConfirm from "@/components/public/ShiftDeclineConfirm"
import SignupEmailConfirmation from "@/components/public/SignupEmailConfirmation"
import TooManyAttemptsNotice from "@/components/public/TooManyAttemptsNotice"
import WaitlistOfferConfirm from "@/components/public/WaitlistOfferConfirm"
import type { AppLocale } from "../locales"
import { messagesFor } from "../messages"
import { textsOutsideCatalogue } from "../outside-catalogue"
import { textsIn } from "../testing"

// The short pages opened from an email (#648), in the pseudo-language, in every state: a text without
// brackets is not in the catalogue. The browser tests see a few states of the real pages only.

const link = { token: "example" }
const shift = { label: "Soir", roleName: "Bar", date: "2030-11-02", startTime: "14:00", endTime: "18:00", waitlist: false, requiresApproval: false }
const signup = {
  eventTitle: "Fête du village", eventSlug: "fete", organizationName: "Les Amis",
  firstShifts: [shift, { ...shift, startTime: "22:00", endTime: "02:00", waitlist: true }, { ...shift, startTime: "08:00", requiresApproval: true }],
  identity: { name: "Léa Muller", phone: "079" }, deadline: { day: "vendredi 1er novembre", time: "18:00" }, counts: null,
}
const call = { eventTitle: "Fête du village", poste: "Bar", day: "Samedi 2 novembre", hours: { start: "14h", end: "18h", nextDay: false }, place: "Salle", requiresApproval: false, convention: null }
/** What people wrote, and the dates. */
const OWN = ["Fête du village", "Les Amis", "Bar · Soir", "Bar", "Salle", "Samedi 2 novembre", "samedi 2 novembre", "a@example.org", "Texte écrit par eux"]

const decline = (state: Parameters<typeof ShiftDeclineConfirm>[0]["state"], organizationName?: string) => (
  <ShiftDeclineConfirm {...link} secret="invitation" shiftId="s" state={state} eventTitle="Fête du village" shiftName="Bar" shiftDay="samedi 2 novembre" shiftHours="[de 14h à 18h]" organizationName={organizationName} declinedOn="4 juillet 2026" />
)
const replacement = (state: Parameters<typeof ReplacementCallPage>[0]["state"], details = {}) => (
  <ReplacementCallPage {...link} state={state} details={{ ...call, ...details }} contact="a@example.org" organizationName="Les Amis" siteContact="a@example.org" />
)

const states: [string, ReactElement][] = [
  ...(["pending", "confirmed", "expired", "replaced", "cancelled", "invalid", "unavailable"] as const)
    .map((state): [string, ReactElement] => [`sign-up ${state}`, <SignupEmailConfirmation key="" {...link} state={state} details={signup} />]),
  ["sign-up counts", <SignupEmailConfirmation key="" {...link} state="confirmed" details={{ ...signup, counts: { active: 1, requested: 2, waiting: 1 } }} />],
  ["sign-up without its event", <SignupEmailConfirmation key="" {...link} state="confirmed" details={null} />],
  ["sign-up without a name", <SignupEmailConfirmation key="" {...link} state="pending" details={{ ...signup, organizationName: "" }} />],
  ...(["open", "cancelled", "full", "past", "registered", "declined", "deleted", "invalid"] as const)
    .map((state): [string, ReactElement] => [`decline ${state}`, decline(state)]),
  ...(["open", "active", "requested", "pending", "full", "closed", "gone", "unavailable"] as const)
    .map((state): [string, ReactElement] => [`replacement ${state}`, replacement(state)]),
  ["replacement on approval", replacement("open", { requiresApproval: true, convention: { text: "Texte écrit par eux", hash: "h" } })],
  ["offer unavailable", <WaitlistOfferConfirm key="" {...link} state="unavailable" details={null} contact="a@example.org" />],
  ["too many attempts", <TooManyAttemptsNotice key="" />],
  ["frame and footer", <EmailLinkPage key="">{""}</EmailLinkPage>],
]

const show = (element: ReactElement, locale: AppLocale = "fr-x-pseudo") => render(element, { wrapper: textsIn(locale) })
const reply = (status: number, body: unknown) => vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }))
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }))
const alertText = () => screen.getAllByRole("alert").map((a) => a.textContent).join("")

beforeEach(() => { document.title = "" })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("the pages opened from an email, outside the catalogue", () => {
  it.each(states)("%s: nothing", (_name, element) => {
    const { container } = show(element)
    expect(container.textContent).toMatch(/\[/)
    expect(textsOutsideCatalogue(OWN)).toEqual([])
  })

  it("would see a text left out", () => {
    show(<div><p>Bonjour</p><button aria-label="Fermer">×</button></div>)
    expect(textsOutsideCatalogue(OWN)).toEqual(["Bonjour", "aria-label: Fermer"])
  })

  it.each([[409, "reserved_answer"], [429, "rate_limited"], [500, undefined]])("sign-up refused (%s %s): nothing", async (status, code) => {
    reply(status, { error: code && "Texte du serveur", code })
    show(<SignupEmailConfirmation {...link} state="pending" details={signup} />)
    press("[Confirmer mon inscription]")
    await waitFor(() => expect(alertText()).toMatch(/^\[.+\]$/))
    expect(textsOutsideCatalogue(OWN)).toEqual([])
  })

  it.each([
    [404, { code: "link_gone" }], [403, { code: "org_unavailable" }], [429, { code: "rate_limited" }], [500, {}],
    ...["deleted", "cancelled", "full", "past", "registered"].map((state): [number, object] => [200, { success: false, state, message: "Texte du serveur" }]),
  ])("decline refused (%s %o): nothing", async (status, body) => {
    reply(status, body)
    show(decline("open", "Les Amis"))
    press("[Confirmer que je ne peux pas]")
    await waitFor(() => expect(alertText()).toMatch(/^\[.+\]$/))
    expect(textsOutsideCatalogue(OWN)).toEqual([])
  })

  it("decline recorded: nothing", async () => {
    reply(200, { success: true })
    show(decline("open"))
    press("[Confirmer que je ne peux pas]")
    await screen.findByRole("status")
    expect(textsOutsideCatalogue(OWN)).toEqual([])
  })

  it.each([["overlap", 409], ["minimum_age", 409], ["busy", 409], ["convention", 409], ["full", 409], ["", 429], ["", 500]])("replacement refused (%s %s): nothing, tab title included", async (reason, status) => {
    reply(status, { reason })
    show(replacement("open"))
    press("[Prendre la place]")
    await waitFor(() => expect(alertText() + document.title).toMatch(/\[/))
    expect(textsOutsideCatalogue(OWN)).toEqual([])
  })

  it("replacement taken, stopped, and its convention dialog: nothing", async () => {
    reply(200, { status: "active", stopped: true })
    show(replacement("open", { convention: { text: "Texte écrit par eux", hash: "h" } }))
    press("[Prendre la place]")
    await waitFor(() => expect(alertText()).toContain("[Coche la case"))
    fireEvent.click(screen.getByRole("button", { name: "convention des bénévoles" }))
    expect(screen.getByRole("dialog", { name: "[Convention des bénévoles]" })).toBeTruthy()
    expect(textsOutsideCatalogue(OWN)).toEqual([])
    press("[J'ai lu et j'accepte]")
    press("[Je ne veux plus recevoir ces propositions]")
    expect(textsOutsideCatalogue(OWN)).toEqual([])
    press("[Ne plus en recevoir]")
    await waitFor(() => expect(document.title).toContain("[Tu ne recevras plus ces propositions]"))
    expect(textsOutsideCatalogue(OWN)).toEqual([])
  })
})

describe("the French texts of a page in another language", () => {
  // No second language yet: the French texts under a German locale show where `lang` is set.
  const inGerman = (element: ReactElement) => render(element, { wrapper: textsIn("de" as AppLocale) }).container
  const marked = (c: HTMLElement) => [...c.querySelectorAll('[lang="fr"]')].map((e) => e.textContent)

  it("marks what the organisation wrote", () => {
    expect(marked(inGerman(<SignupEmailConfirmation {...link} state="pending" details={{ ...signup, firstShifts: [shift] }} />))).toEqual(["Fête du village", "Bar · Soir"])
    cleanup()
    const confirmed = inGerman(<SignupEmailConfirmation {...link} state="confirmed" details={signup} />)
    expect(marked(confirmed)).toEqual(["Fête du village"])
    expect(confirmed.textContent).toContain("Ton adresse est confirmée pour Fête du village.")
    cleanup()
    expect(marked(inGerman(decline("open")))).toEqual(["Bar", "Fête du village"])
    cleanup()
    expect(marked(inGerman(replacement("open")))).toEqual(["Fête du village", "Bar", "Salle"])
  })

  it("leaves the server's sentence unmarked, and adds nothing in French", async () => {
    reply(500, { error: "Erreur du serveur" })
    const c = inGerman(<SignupEmailConfirmation {...link} state="pending" details={null} />)
    press("Confirmer mon inscription")
    await waitFor(() => expect(c.textContent).toContain("Erreur du serveur"))
    expect(marked(c)).not.toContain("Erreur du serveur")
    cleanup()
    expect(show(<SignupEmailConfirmation {...link} state="pending" details={signup} />, "fr").container.querySelector("[lang]")).toBeNull()
  })
})

describe("a closed space on a page not converted yet", () => {
  it("shows the catalogue's French without a translator", () => {
    const { volunteer } = messagesFor("fr").orgUnavailable
    const { container } = render(<OrgUnavailableText audience="volunteer" contact="a@example.org" />)
    expect(container.textContent).toBe(`${volunteer.text}${volunteer.contactIntro} a@example.org${volunteer.contactOutro}`)
  })
})
