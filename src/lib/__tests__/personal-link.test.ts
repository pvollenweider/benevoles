import { frenchTimes } from "../spoken-time-answer"
import { describe, it, expect } from "vitest"
import { lastLinkEmailMoment, LINK_REQUEST_LIMIT, PERSONAL_LINK_DOC_LINKS, showsLostLinkEntry } from "../personal-link"
import frMyPage from "../../../messages/fr/personal/my-page.json"
import frLinkRequest from "../../../messages/fr/public/link-request.json"
import { replySentence } from "../route-replies"
import { readDocUnits } from "../doc-units"
import { renderDocUnit } from "../public-content"

// The personal link explained (#376).
describe("personal link copy", () => {
  it("dates the last email in the organization's time zone, nothing when unknown", () => {
    expect(lastLinkEmailMoment(frenchTimes, "2026-07-04T08:30:00Z", "Europe/Zurich")).toBe("samedi 4 juillet à 10:30")
    expect(lastLinkEmailMoment(frenchTimes, null, "Europe/Zurich")).toBeNull()
    expect(lastLinkEmailMoment(frenchTimes, "nope", "Europe/Zurich")).toBeNull()
  })

  it("never confirms whether an address is registered, and says the link is private", () => {
    expect(frLinkRequest.sent).toMatch(/^Demande enregistrée\. Si une inscription existe/)
    expect(frMyPage.link.text).toBe("Ce lien personnel permet de voir, modifier et annuler tes inscriptions.")
    expect(LINK_REQUEST_LIMIT).toBe(3)
  })
})

// The throttle and the per-address cap can drop the email silently: no answer claims it left.
describe("link request answers", () => {
  it("never claim an email left, and say what to do when nothing arrives", () => {
    for (const text of [replySentence("linkSent")]) {
      expect(text).toMatch(/^Demande enregistrée/)
      expect(text).not.toMatch(/vient de partir|a été envoyé|est parti/)
      expect(text).toContain("Rien reçu ? Regarde dans tes indésirables.")
    }
    expect(frLinkRequest.sent).toContain("Le dernier lien reçu reste valable. Après plusieurs demandes, attends une heure avant de redemander.")
    expect(replySentence("linkSent")).toContain("Le lien de cette page reste valable.")
  })
})

// « J'ai perdu mon lien personnel » on the event page (#1097).
describe("lost link entry", () => {
  it("is offered to a visitor without a session, never in the organiser's preview", () => {
    expect(showsLostLinkEntry({ preview: false, sessionRegistrations: 0 })).toBe(true)
    expect(showsLostLinkEntry({ preview: false, sessionRegistrations: 2 })).toBe(false)
    expect(showsLostLinkEntry({ preview: true, sessionRegistrations: 0 })).toBe(false)
  })

  it("promises nothing about the address and names no gender (#582)", () => {
    expect(frLinkRequest.intro).toMatch(/^Si une inscription existe à cette adresse/)
    for (const text of [frLinkRequest.submit.lost]) expect(text).not.toMatch(/·|\(e\)/)
    expect(frLinkRequest.submit.invalid).toBe("Recevoir un nouveau lien")
  })

  it.each(Object.entries(PERSONAL_LINK_DOC_LINKS))("%s opens an existing page and heading of content/guide/", (_name, href) => {
    const [pathname, anchor] = href.split("#")
    const unit = readDocUnits().find((u) => u.slug === pathname.replace(/^\/doc\//, ""))
    expect(unit, pathname).toBeDefined()
    if (anchor) expect([...renderDocUnit(unit!).matchAll(/<h[2-6] id="([^"]*)"/g)].map((m) => m[1])).toContain(anchor)
  })
})
