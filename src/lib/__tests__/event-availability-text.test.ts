// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { textsOf } from "@/i18n/testing"
import { describe, expect, it } from "vitest"
import { answersOpen, linkStateText, deadlineInputIsPast, eventDatesLabel, organiserDeadlineSentence, remindHintText, sendResultIsWarning, sendResultText, zoneLabel } from "../event-availability-text"
import { availabilityLinksToResend } from "../member-address-change"

const collection = textsOf("availabilityCollection")
const overview = textsOf("eventAvailability")

const TZ = "Europe/Zurich"

describe("dated availability texts (#1146)", () => {
  it("is open before the deadline, closed at and after it, open without one", () => {
    const deadline = new Date("2099-07-01T21:59:00Z")
    expect(answersOpen(null)).toBe(true)
    expect(answersOpen(deadline, new Date("2099-07-01T21:58:59Z"))).toBe(true)
    expect(answersOpen(deadline, deadline)).toBe(false)
  })

  it("says the deadline in the event's zone, to the organisers", () => {
    const deadline = "2099-07-01T21:59:00Z"
    expect(organiserDeadlineSentence(collection, null, true, TZ)).toContain("Pas de date limite")
    expect(organiserDeadlineSentence(collection, deadline, false, TZ)).toContain("rouvrir la collecte")
  })

  it("counts the links that stop working when collection is turned off", () => {
    expect(collection("refused.turnOff", { count: 1 })).toMatch(/^Le lien envoyé à 1 personne cessera/)
    expect(collection("refused.turnOff", { count: 3 })).toMatch(/^Les liens envoyés à 3 personnes cesseront/)
    expect(collection("refused.turnOff", { count: 3 })).toContain("réponses déjà données sont gardées")
  })

  it("reports a send and a reminder", () => {
    expect(sendResultText(overview, { asked: 3, emailsQueued: 2, recentlySkipped: 0, withoutEmail: 1 })).toBe("2 demandes envoyées. 1 sans adresse email : vous pouvez saisir leurs réponses vous-même.")
    expect(sendResultText(overview, { asked: 1, emailsQueued: 0, recentlySkipped: 1, withoutEmail: 0 }, true)).toBe("Attention : aucune relance envoyée. 1 personne déjà contactée il y a moins de 48 h, laissée de côté.")
    expect(sendResultText(overview, { asked: 4, emailsQueued: 0, recentlySkipped: 4, withoutEmail: 0 })).toBe("Attention : aucun email envoyé. 4 personnes déjà contactées il y a moins de 5 minutes, laissées de côté.")
    expect(sendResultIsWarning({ asked: 4, emailsQueued: 0, recentlySkipped: 4, withoutEmail: 0 })).toBe(true)
    expect(sendResultIsWarning({ asked: 3, emailsQueued: 2, recentlySkipped: 0, withoutEmail: 1 })).toBe(false)
  })

  it("tells the organisers who has no valid link any more (independent review)", () => {
    expect(remindHintText(overview, 0, 0)).toBe("Personne à relancer avec son lien actuel.")
    expect(remindHintText(overview, 2, 0)).toBe("2 personnes sans réponse. Une personne contactée il y a moins de 48 h n'est pas relancée.")
    expect(remindHintText(overview, 0, 4)).toBe("Personne à relancer avec son lien actuel. 4 personnes sans réponse n'ont plus de lien valable : demandez de nouveau.")
    expect(remindHintText(overview, 1, 1)).toContain("1 personne sans réponse n'a plus de lien valable")
  })

  it("says each link state on its own, with at most one colon", () => {
    const when = () => "vendredi 30 octobre à 23h51"
    const link = (over: Partial<{ email: string | null; hasLink: boolean; sentAt: string | null; lastRemindedAt: string | null }>, enabled = true) => linkStateText(overview, { email: "a@example.org", hasLink: true, sentAt: null, lastRemindedAt: null, ...over }, enabled, when)
    expect(link({ hasLink: false })).toBe("Lien désactivé, à demander de nouveau")
    expect(link({ hasLink: false }, false)).toBe("Lien désactivé (collecte arrêtée)")
    expect(link({ sentAt: "x" })).toBe("Lien envoyé le vendredi 30 octobre à 23h51")
    expect(link({ sentAt: "x", lastRemindedAt: "y" })).toBe("Lien renvoyé le vendredi 30 octobre à 23h51")
    expect(link({})).toBe("Lien prêt")
    for (const t of [link({ email: null }), link({ hasLink: false }), link({ sentAt: "x" })]) expect(t.split(":").length).toBeLessThanOrEqual(2)
  })

  it("names the zone and spots a deadline already past", () => {
    expect(zoneLabel(collection, "Europe/Zurich")).toBe("heure suisse (Europe/Zurich)")
    expect(zoneLabel(collection, "Europe/Paris")).toBe("fuseau horaire Europe/Paris")
    const now = new Date("2026-10-30T12:00:00Z")
    expect(deadlineInputIsPast("2026-10-30T12:59", "Europe/Zurich", now)).toBe(true)
    expect(deadlineInputIsPast("2026-10-30T13:01", "Europe/Zurich", now)).toBe(false)
    expect(deadlineInputIsPast("", "Europe/Zurich", now)).toBe(false)
  })

  it("names the event's dates", () => {
    expect(eventDatesLabel(collection, new Date("2099-07-04"), new Date("2099-07-04"))).toBe("le samedi 4 juillet")
    expect(eventDatesLabel(collection, new Date("2099-07-10"), new Date("2099-07-12"))).toBe("du vendredi 10 juillet au dimanche 12 juillet")
  })
})

describe("availabilityLinksToResend (#1146)", () => {
  const now = new Date("2099-06-01T10:00:00Z")
  const base = { hasLink: true, collecting: true, deadline: null, eventEndDate: new Date("2099-07-12") }
  it("sends the renewed live links of events still collecting, before their deadline", () => {
    const requests = [
      { ...base, id: "ok" },
      { ...base, id: "revoked", hasLink: false },
      { ...base, id: "off", collecting: false },
      { ...base, id: "late", deadline: new Date("2099-05-31T00:00:00Z") },
      { ...base, id: "past", eventEndDate: new Date("2099-05-01") },
    ]
    expect(availabilityLinksToResend({ newEmail: "new@example.org", active: true, requests }, now)).toEqual(["ok"])
  })
  it("sends nothing without a new address or to an inactive member", () => {
    expect(availabilityLinksToResend({ newEmail: null, active: true, requests: [{ ...base, id: "a" }] }, now)).toEqual([])
    expect(availabilityLinksToResend({ newEmail: "x@example.org", active: false, requests: [{ ...base, id: "a" }] }, now)).toEqual([])
  })
})
