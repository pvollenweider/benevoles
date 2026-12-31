// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { frenchAnswers } from "../answers"
import { messagesFor, type Messages } from "../messages"

// What the routes answer organisers and the operator (#1981).
const VIEWS = ["accountAnswers", "commonAnswers", "eventAnswers", "memberAnswers", "messageAnswers", "operatorAnswers", "planningAnswers", "registrationAnswers", "settingsAnswers"] as const satisfies readonly (keyof Messages)[]

type Texts = { [key: string]: string | Texts }
const flat = (texts: Texts, at = ""): [string, string][] =>
  Object.entries(texts).flatMap(([key, text]) => (typeof text === "string" ? [[at + key, text] as [string, string]] : flat(text, `${at}${key}.`)))

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
  f.isDirectory() ? (f.name.startsWith("__") ? [] : files(path.join(dir, f.name))) : f.name.endsWith(".ts") ? [path.join(dir, f.name)] : [])
const sources = [...files("src/app/api"), ...files("src/lib")].map((f) => readFileSync(f, "utf8"))

describe.each(VIEWS)("%s", (view) => {
  const texts = flat(messagesFor("fr")[view])

  it("answers every sentence as it is written, with its values in place", () => {
    const say = frenchAnswers(view) as unknown as (key: string, values: Record<string, unknown>) => string
    for (const [key, text] of texts) {
      if (text.includes(", plural,")) continue
      const names = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
      const expected = names.reduce((rest, name) => rest.replaceAll(`{${name}}`, `<${name} d'ici>`), text)
      expect(say(key, Object.fromEntries(names.map((name) => [name, `<${name} d'ici>`]))), key).toBe(expected)
    }
  })

  it("holds no sentence that nothing answers", () => {
    const readers = sources.filter((s) => s.includes(`frenchAnswers("${view}")`))
    expect(texts.map(([key]) => key).filter((key) => !readers.some((s) => s.includes(`("${key}"`)))).toEqual([])
  })
})

it("agrees with the number of dates that have sign-ups", () => {
  const say = frenchAnswers("planningAnswers")
  expect(say("rota.withPeople", { count: 1 })).toBe("1 date a déjà des inscrits.")
  expect(say("rota.withPeople", { count: 3 })).toBe("3 dates ont déjà des inscrits.")
})
