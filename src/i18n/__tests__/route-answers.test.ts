// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { AvailabilityAckError } from "@/lib/availability-assist-data"
import { swapsOffConfirmText } from "@/lib/shift-swap-data"
import { swapAckRefusal } from "@/lib/shift-swap-server"
import { signupConflictReason } from "@/lib/signup-conflict"
import { serverTexts } from "../answers"
import { activityChanges, messagesFor, type Messages } from "../messages"

// What the routes answer organisers, the operator and the people who sign up (#1981).
const VIEWS = ["accountAnswers", "assistantAnswers", "assistantRights", "commonAnswers", "eventAnswers", "logNames", "logValues", "memberAnswers", "messageAnswers", "operatorAlerts", "operatorAnswers", "planningAnswers", "pushMessages", "registrationAnswers", "reminderOutcomes", "settingsAnswers", "sharePreview", "volunteerAnswers"] as const satisfies readonly (keyof Messages)[]

type Texts = { [key: string]: string | Texts }
const flat = (texts: Texts, at = ""): [string, string][] =>
  Object.entries(texts).flatMap(([key, text]) => (typeof text === "string" ? [[at + key, text] as [string, string]] : flat(text, `${at}${key}.`)))

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
  f.isDirectory() ? (f.name.startsWith("__") ? [] : files(path.join(dir, f.name))) : f.name.endsWith(".ts") ? [path.join(dir, f.name)] : [])
// The organisation's page reads a few of its sentences through `orgHomeWords`.
const sources = [...files("src/app/api"), ...files("src/lib"), "src/app/page.tsx"].map((f) => readFileSync(f, "utf8"))

describe.each(VIEWS)("%s", (view) => {
  const texts = flat(messagesFor("fr")[view])

  it("answers every sentence as it is written, with its values in place", () => {
    const say = serverTexts(view) as unknown as (key: string, values: Record<string, unknown>) => string
    for (const [key, text] of texts) {
      if (/, (plural|select),/.test(text)) continue
      const names = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
      const expected = names.reduce((rest, name) => rest.replaceAll(`{${name}}`, `<${name} d'ici>`), text)
      expect(say(key, Object.fromEntries(names.map((name) => [name, `<${name} d'ici>`]))), key).toBe(expected)
    }
  })

  it("holds no sentence that nothing answers", () => {
    const readers = sources.filter((s) => new RegExp(`(?:server|french)Texts\\("${view}"[,)]`).test(s) || (view === "sharePreview" && s.includes("orgHomeWords(")))
    // A key with a value in it: say(`restore.cancelledBy.${who}`).
    const read = (s: string, key: string) => s.includes(`("${key}"`) || s.includes(`(\`${key.slice(0, key.lastIndexOf(".") + 1)}\${`) || s.includes(`textForCode(say, "${key.slice(0, key.lastIndexOf("."))}"`) || s.includes(`textForCode(names, "${key.slice(0, key.lastIndexOf("."))}"`)
    expect(texts.map(([key]) => key).filter((key) => !readers.some((s) => read(s, key)))).toEqual([])
  })

  it("says a sentence that an activity words differently with the event's kind", () => {
    const own = flat(((activityChanges as Record<string, Texts>)[view]) ?? {}).map(([key]) => key)
    const withoutKind = sources.flatMap((s) => [...s.matchAll(new RegExp(`const (\\w+) = (?:server|french)Texts\\("${view}"\\)`, "g"))].flatMap(([, name]) => own.filter((key) => s.includes(`${name}("${key}"`))))
    expect(withoutKind).toEqual([])
  })
})

it("agrees with the number of dates that have sign-ups", () => {
  const say = serverTexts("planningAnswers")
  expect(say("rota.withPeople", { count: 1 })).toBe("1 date a déjà des inscrits.")
  expect(say("rota.withPeople", { count: 3 })).toBe("3 dates ont déjà des inscrits.")
})

describe("counts and choices in the shared modules' answers", () => {
  it("agrees with the number", () => {
    expect(swapsOffConfirmText(1, "benevolat")).toBe("1 demande d'échange en cours sera annulée et les bénévoles concernés prévenus par email.")
    expect(swapsOffConfirmText(2, "benevolat")).toBe("2 demandes d'échange en cours seront annulées et les bénévoles concernés prévenus par email.")
    expect(swapsOffConfirmText(2, "activite")).toBe("2 demandes d'échange en cours seront annulées et les personnes concernées prévenues par email.")
    const planning = serverTexts("planningAnswers")
    expect(planning("sector.stillUsed", { count: 1 })).toBe("Ce secteur regroupe encore 1 poste : confirmez qu'il passe dans « Autres postes ».")
    expect(planning("sector.stillUsed", { count: 4 })).toBe("Ce secteur regroupe encore 4 postes : confirmez qu'ils passent dans « Autres postes ».")
  })

  it("tells an exchange that needs a confirmation for one person or both", () => {
    const said = (...ids: string[]) => {
      const result = swapAckRefusal(new AvailabilityAckError(ids.map((volunteerId, i) => ({ volunteerId, shiftId: `s${i}`, key: `k${i}`, state: "outside", said: { state: "outside", ranges: [], totalMinutes: 60, coveredMinutes: 0, outsideMinutes: 60, unknownMinutes: 0, needsAck: true } })) as unknown as AvailabilityAckError["missing"]))
      return result.ok ? null : result.error
    }
    expect(said("a", "a")).toBe("Une des personnes a indiqué ne pas être disponible pendant une partie du créneau qu'elle recevrait : cochez la confirmation pour valider l'échange quand même. L'échange n'a pas été effectué.")
    expect(said("a", "b")).toBe("Les deux personnes ont indiqué ne pas être disponibles pendant une partie du créneau qu'elles recevraient : cochez la confirmation pour valider l'échange quand même. L'échange n'a pas été effectué.")
  })
})

describe("why a sign-up was not recorded, in the email to the address's owner", () => {
  it("agrees with the number of shifts and names what is held", () => {
    expect(signupConflictReason({ kind: "role_limit", roleName: "Bar", max: 1 }, "benevolat")).toBe("cette demande dépasserait la limite de 1 créneau pour le poste « Bar »")
    expect(signupConflictReason({ kind: "role_limit", roleName: "Bar", max: 3 }, "benevolat")).toBe("cette demande dépasserait la limite de 3 créneaux pour le poste « Bar »")
    expect(signupConflictReason({ kind: "duplicate", shift: null }, "benevolat")).toBe("tu as déjà une inscription ou une place en liste d'attente pour l'un de ces créneaux")
  })
})
