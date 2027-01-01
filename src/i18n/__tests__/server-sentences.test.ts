// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, expect, it, vi } from "vitest"
import { conditionText, manualAddNoticeLog, overrideLogValue, policySummary } from "@/lib/log-values"
import { mcpScopeLabel } from "@/lib/mcp-scope-label"
import { MCP_SCOPES } from "@/lib/mcp-oauth"
import { eventLead, orgHomeDescription, wantedOn } from "@/lib/share-sentences"
import type { WorkloadPolicy } from "@/lib/workload-policy"
import { frenchTexts, serverTexts } from "../answers"

vi.mock("@/lib/prisma", () => ({ prisma: {} }))

// What the server writes by itself (#1981): kept in a log or in a history, or sent without a page.
// The stored ones must stay word for word: older entries hold them.

describe("the values of an event's log", () => {
  it("say a question's condition", () => {
    expect(conditionText(["Oui"], "Tu manges avec nous ?")).toBe("Si « Oui » à « Tu manges avec nous ? »")
    expect(conditionText(["Oui", "{x} <b>", "l'été"], "Et {toi} ?")).toBe("Si « Oui » ou « {x} <b> » ou « l'été » à « Et {toi} ? »")
  })

  it("say whether a manual addition emailed the person", () => {
    const reasons = (["no_email", "self", "past"] as const).map((reason) => manualAddNoticeLog({ send: false, reason }))
    expect(reasons).toEqual(["non envoyé : sans adresse email", "non envoyé : inscription de soi-même", "non envoyé : créneau déjà commencé"])
  })

  it("say the state of a shift confirmed anyway", () => {
    const state = (full: boolean, markedFull: boolean, closed: boolean) => overrideLogValue({ full, markedFull, closed, occupied: 1200, capacity: 1200 })
    expect([state(true, false, false), state(true, true, false), state(true, false, true), state(true, true, true), state(false, false, true)]).toEqual([
      "complet, 1201 sur 1200", "marqué complet, 1201 sur 1200", "complet, inscriptions fermées, 1201 sur 1200",
      "marqué complet, inscriptions fermées, 1201 sur 1200", "inscriptions fermées, 1201 sur 1200",
    ])
  })

  it("summarise the workload rules, with and without each optional one", () => {
    const base = { serviceDayStart: "05:00", maxContinuousMinutes: 360, minBreakMinutes: 30, maxDailyMinutes: 630, maxEventMinutes: 2400, minRestMinutes: 600, maxIdleGapMinutes: 125 }
    const windows = [{ start: "11:30", end: "14:00" }, { start: "18:00", end: "21:00" }]
    const head = "journée dès 05:00, 6 h sans pause de 30 min, 10 h 30/journée, 40 h au total, repos 10 h, attente 2 h 05"
    const say = (more: object) => policySummary({ ...base, ...more } as unknown as WorkloadPolicy)
    expect(say({})).toBe(head)
    expect(say({ offDay: { apply: false }, meal: { apply: false }, travel: { apply: false }, minors: { apply: false } })).toBe(`${head}, sans règle de jours sans mission, sans règle de repas, sans règle de trajet, sans règle pour les moins de 18 ans`)
    expect(say({
      offDay: { apply: true, minOffDays: 1, windowDays: 6 }, meal: { apply: true, minutes: 30, windows, days: "all" }, travel: { apply: true, minutes: 15 },
      minors: { apply: true, maxDailyMinutes: 480, maxContinuousMinutes: 270, minBreakMinutes: 30, minRestMinutes: 720 },
    })).toBe(`${head}, 1 jour(s) sans mission sur 6, repas 30 min (11:30-14:00, 18:00-21:00, tous les jours), 15 min entre deux lieux, moins de 18 ans 8 h/journée, 4 h 30 sans pause de 30 min, repos 12 h`)
    expect(say({ meal: { apply: true, minutes: 30, windows, days: ["2031-07-04", "2031-07-05"] } })).toBe(`${head}, repas 30 min (11:30-14:00, 18:00-21:00, 2 jour(s))`)
  })
})

describe("the reminders on the phone", () => {
  const push = serverTexts("pushMessages")
  it("name the only shift, or count them", () => {
    expect(push("custom", { count: 1, shift: "Bar {soir}", day: "lundi 1er juin" })).toBe("Rappel : ton créneau « Bar {soir} » du lundi 1er juin arrive.")
    expect(push("custom", { count: 3, shift: "Bar", day: "lundi 1er juin" })).toBe("Rappel : tes 3 créneaux du lundi 1er juin arrivent.")
    const usual = (["reminder_j2", "reminder_j1", "reminder_dd"] as const).map((kind) => [1, 2].map((count) => push(`usual.${kind}`, { count, shift: "Bar" })))
    expect(usual).toEqual([
      ["Rappel : votre créneau \"Bar\" commence dans 2 jours.", "Rappel : vos 2 créneaux commencent dans 2 jours."],
      ["Rappel : votre créneau \"Bar\" commence demain.", "Rappel : vos 2 créneaux commencent demain."],
      ["Rappel : votre créneau \"Bar\" commence aujourd'hui.", "Rappel : vos 2 créneaux commencent aujourd'hui."],
    ])
  })
})

describe("the alerts to the operator", () => {
  const say = frenchTexts("operatorAlerts")
  it("name the organisation of a reached limit, when there is one", () => {
    expect(say("sendLimit.dropped", { limit: "trop de demandes", organisation: "none" })).toBe("Emails abandonnés : trop de demandes. Pendant l'heure, les demandes suivantes pour une même adresse sont ignorées.")
    expect(say("sendLimit.held", { limit: "plafond", organisation: "org_1" })).toBe("Emails retenus : plafond (organisation org_1). Ils partiront à la fin de la fenêtre.")
  })

  it("agree with the number of spaces deactivated", () => {
    expect(say("inactivity.message", { count: 1, names: "Club" })).toBe("1 espace désactivé sans réponse aux trois messages envoyés : Club.")
    expect(say("inactivity.message", { count: 2, names: "Club, Asso" })).toBe("2 espaces désactivés sans réponse aux trois messages envoyés : Club, Asso.")
  })
})

it("has a label for every right of an assistant", () => {
  for (const scope of MCP_SCOPES) expect(mcpScopeLabel(scope), scope).toMatch(/^(Voir|Préparer|Proposer) /)
})

it("writes the names of a shared event as they are", () => {
  const event = { organizationName: "L'Écho {du} <Lac>", title: "Fête d'été", dates: "le 1er juin 2031" }
  expect(eventLead({ ...event, word: "benevole" })).toBe("L'Écho {du} <Lac> cherche des bénévoles pour Fête d'été, le 1er juin 2031.")
  expect(eventLead({ ...event, word: "membre" })).toBe("L'Écho {du} <Lac> cherche du monde pour Fête d'été, le 1er juin 2031.")
  expect(wantedOn("benevole", "du 1er au 3 juin 2031")).toBe("Bénévoles recherchés du 1er au 3 juin 2031.")
  expect(wantedOn("membre", "du 1er au 3 juin 2031")).toBe("On cherche du monde du 1er au 3 juin 2031.")
  expect(orgHomeDescription("Le Club", "membre")).toBe("Le Club cherche du monde : choisissez vos créneaux et inscrivez-vous en ligne, sans créer de compte.")
})
