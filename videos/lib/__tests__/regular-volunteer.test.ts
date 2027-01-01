// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, test } from "vitest"
import { rhythmText } from "../../../src/lib/rhythm-answer"
import { recurrenceDays } from "../../../src/lib/shift-recurrence"
import { surnameOf } from "../fixture-names"
import { REGULAR_PERSON_EMAIL, regularFixture, regularSeason } from "../regular-volunteer-fixture"
import { estimateSentences, sentenceFor } from "../sentence-timing"

const root = path.resolve(__dirname, "../../..")
const read = (file: string) => readFileSync(path.join(root, file), "utf8")
const recorder = read("videos/lib/record-regular-volunteer.ts")
const [signup, leave] = recorder.split("export async function recordRegularLeave")

// The two volunteer videos about a regular slot: scenes and cues agree with the manifests, the
// story's months agree with the fixture, and the tools that film and review them accept them.
describe.each([
  ["VOLUNTEER_REGULAR_SIGNUP", "volunteer-regular-signup", signup],
  ["VOLUNTEER_REGULAR_LEAVE", "volunteer-regular-leave", leave],
])("%s", (id, slug, source) => {
  const manifest = JSON.parse(read(`videos/manifests/${slug}.json`)) as { segments: { id: string; transcript: string; fallbackDurationMs: number }[] }

  test("every segment is a scene in the manifest's order, and every cue lands on one sentence of it", () => {
    expect([...source.matchAll(/await scene\("([^"]+)"/g)].map((m) => m[1])).toEqual(manifest.segments.map((s) => s.id))
    for (const [, scene, body] of source.matchAll(/await scene\("([^"]+)", async (?:at|\(\)) => \{([\s\S]*?)\n  \}\)/g)) {
      const segment = manifest.segments.find((s) => s.id === scene)!
      const sentences = estimateSentences(segment.transcript, segment.fallbackDurationMs)
      for (const [, cue] of body.matchAll(/await at\("([^"]+)"\)/g)) expect(() => sentenceFor(sentences, cue)).not.toThrow()
    }
  })

  test("the script says the narration word for word", () => {
    const script = read(`videos/scripts/${slug}.md`)
    for (const segment of manifest.segments) expect(script).toContain(segment.transcript)
  })

  test("the tools that seed, film and review it accept it", () => {
    for (const tool of ["local-production", "audit-audiovisual", "audit-full-final-audio", "record"]) expect(read(`videos/tools/${tool}.ts`)).toContain(`"${id}"`)
    expect(read("videos/tools/local-production.ts")).toContain(`"${slug}"`)
    expect(read("scripts/seed-video-scenario.ts")).toContain(`"${slug}"`)
  })
})

describe("the regular slot of the story", () => {
  test("six Thursdays from January to June, three of them before the absence of April", () => {
    for (const now of ["2026-12-23T10:00:00Z", "2027-03-02T10:00:00Z", "2029-12-31T23:30:00Z"]) {
      const season = regularSeason(new Date(now))
      const { days } = recurrenceDays({ from: season.from, until: season.until, weekdays: [4], everyWeeks: 1, monthWeeks: [2], holidays: "none", closures: [] })
      expect(days.map((d) => Number(d.slice(5, 7)))).toEqual([1, 2, 3, 4, 5, 6])
      expect(days.filter((d) => d < season.absenceFrom)).toHaveLength(3)
      expect(days[0] > now.slice(0, 10)).toBe(true)
    }
  })

  test("the rhythm is the product's own wording, and the people are the invented cast", () => {
    expect(regularFixture.rhythm).toBe(rhythmText({ weekdays: [4], everyWeeks: 1, monthWeeks: [2] }))
    for (const person of Object.values(regularFixture.people)) {
      expect(person.email).toMatch(REGULAR_PERSON_EMAIL)
      expect(surnameOf(person.firstName)).toBeTruthy()
    }
  })
})
