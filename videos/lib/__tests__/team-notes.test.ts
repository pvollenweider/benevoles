// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, test } from "vitest"
import { TEAM_NOTE_POSTED, TEAM_NOTE_SUBMIT, TEAM_NOTE_WARNING, TEAM_NOTES_SETTING_LABEL, TEAM_NOTES_TITLE } from "../../../src/lib/team-notes-copy"
import { teamNoteProblem, teamNoteRoles } from "../../../src/lib/team-notes"
import { surnameOf } from "../fixture-names"
import { estimateSentences, sentenceFor } from "../sentence-timing"
import { NOTES_PERSON_EMAIL, notesDay, notesFixture, notesShift } from "../team-notes-fixture"

const root = path.resolve(__dirname, "../../..")
const read = (file: string) => readFileSync(path.join(root, file), "utf8")
const recorder = read("videos/lib/record-team-notes.ts")
const manifest = JSON.parse(read("videos/manifests/team-notes.json")) as { segments: { id: string; transcript: string; fallbackDurationMs: number }[] }

describe("TEAM_NOTES", () => {
  test("every segment is a scene in the manifest's order, and every cue lands on one sentence of it", () => {
    expect([...recorder.matchAll(/await scene\("([^"]+)"/g)].map((m) => m[1])).toEqual(manifest.segments.map((s) => s.id))
    let cues = 0
    for (const [, scene, body] of recorder.matchAll(/await scene\("([^"]+)", async (?:at|\(\)) => \{([\s\S]*?)\n  \}\)/g)) {
      const segment = manifest.segments.find((s) => s.id === scene)!
      const sentences = estimateSentences(segment.transcript, segment.fallbackDurationMs)
      for (const [, cue] of body.matchAll(/await at\("([^"]+)"\)/g)) { cues++; expect(() => sentenceFor(sentences, cue)).not.toThrow() }
    }
    expect(cues).toBeGreaterThan(5)
  })

  test("the script says the narration word for word", () => {
    const script = read("videos/scripts/team-notes.md")
    for (const segment of manifest.segments) expect(script).toContain(segment.transcript)
  })

  test("the tools that seed, film and review it accept it", () => {
    for (const tool of ["local-production", "audit-audiovisual", "audit-full-final-audio", "record"]) expect(read(`videos/tools/${tool}.ts`)).toContain('"TEAM_NOTES"')
    expect(read("videos/tools/local-production.ts")).toContain('"team-notes"')
    expect(read("scripts/seed-video-scenario.ts")).toContain('"team-notes"')
  })

  test("the recorder looks for the product's own labels", () => {
    for (const label of [TEAM_NOTES_SETTING_LABEL, TEAM_NOTES_TITLE, TEAM_NOTE_SUBMIT, TEAM_NOTE_WARNING, TEAM_NOTE_POSTED]) expect(recorder).toContain(label)
  })
})

describe("the café of the story", () => {
  test("Sarah can write from her shift under way, Lucas can only read before his", () => {
    for (const now of ["2026-12-25T07:40:00Z", "2027-07-01T19:59:00Z", "2027-01-10T03:00:00Z"].map((d) => new Date(d))) {
      const { day, startTime, endTime } = notesShift(now)
      const shift = (id: string, offset: number) => ({ id, roleName: notesFixture.role, date: `${notesDay(day, offset)}T00:00:00.000Z`, startTime, endTime })
      expect(teamNoteRoles([shift("sarah", 0)], now, "Europe/Zurich")).toEqual([{ roleName: notesFixture.role, writeShiftId: "sarah" }])
      expect(teamNoteRoles([shift("lucas", 1)], now, "Europe/Zurich")).toEqual([{ roleName: notesFixture.role, writeShiftId: null }])
    }
    expect(() => notesShift(new Date("2026-12-25T22:30:00Z"))).toThrow(/between 4:00 and 22:00/)
  })

  test("the notes are valid and the people are the invented cast", () => {
    for (const note of [notesFixture.oldNote, notesFixture.newNote]) expect(teamNoteProblem(note)).toBeNull()
    for (const person of [notesFixture.owner, ...Object.values(notesFixture.people)]) {
      expect(person.email).toMatch(NOTES_PERSON_EMAIL)
      expect(surnameOf(person.firstName)).toBeTruthy()
    }
  })
})
