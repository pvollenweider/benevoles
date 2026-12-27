// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it, expect } from "vitest"

/**
 * The organisation chooses « bénévole » or « membre » (#1919): a page or an email the people who
 * sign up read must take the word from src/lib/registrant-word.ts, never write « bénévole » itself.
 */

/** Pages and components of the people who sign up, and the modules holding their sentences. */
const ROOTS = [
  "src/app/[eventSlug]", "src/app/my", "src/app/remplacement", "src/app/confirmation", "src/app/disponibilites", "src/app/inscription",
  "src/app/mes-inscriptions", "src/app/ne-peux-pas", "src/app/passation", "src/app/waitlist", "src/components/public", "src/components/DayTimeline.tsx",
  "public/sw.js", "src/app/api/public", "src/lib/notifications/templates",
]
const COPY = ["shift-roster-text", "shift-swap-text", "team-notes-copy", "replacement-call", "volunteer-manifest"].map((f) => `src/lib/${f}.ts`)
/** Not read by the people who sign up: the public site's own pages, the sector leaders', and the organisers' emails. */
const OTHER_READERS = new Set([
  "NotFoundPage.tsx", "LandingStartGuides.tsx", "SectorLeaderRoster.tsx", "SignupForm.tsx",
  "sector-leaders.ts", "minimum-alert.ts", "answers-changed.ts", "administration.ts", "availability-changed.ts",
])

/** Sentences that keep the word, each with its reason. */
const ALLOWED: RegExp[] = [
  /convention des bénévoles/i, // its name, whatever the organisation's word
  /la page telle que la verront les bénévoles|le bénévole y/, // the organiser's preview
  /marquer les présences .* des bénévoles attendus|Deux bénévoles de \$\{d\.eventTitle\}/, // front-desk and organisers' emails
]

function strip(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, "")).replace(/(^|\s)\/\/.*$/gm, "$1")
}

/** The lines of a source that write the word themselves, comments apart. */
function hardCoded(source: string): string[] {
  return strip(source).split("\n").filter((l) => /b(?:é|e\u0301)n(?:é|e\u0301)vol/i.test(ALLOWED.reduce((s, a) => s.replace(a, ""), l))).map((l) => l.trim())
}

function files(path: string): string[] {
  if (/\.(tsx?|js)$/.test(path)) return [path]
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name) && !e.parentPath.includes("__tests__") && !OTHER_READERS.has(e.name))
    .map((e) => join(e.parentPath, e.name))
}

describe("no « bénévole » written in the pages of the people who sign up", () => {
  it("pages and components take the organisation's word", () => {
    const found = ROOTS.flatMap(files).flatMap((f) => hardCoded(readFileSync(f, "utf8")).map((l) => `${f}: ${l}`))
    expect(found).toEqual([])
  })

  it("the modules of their sentences hold it only for organisers, or for the default word", () => {
    // Constants of the organisers' settings live beside the roster's sentences.
    const organiser = /^export const (ROSTER_(ORG|SETTING|ENABLE|PUBLISH)|TEAM_NOTES_(SETTING|ADMIN)|SWAPS_(OPTION|SETTING))/
    const found = COPY.flatMap((f) => hardCoded(readFileSync(f, "utf8")).filter((l) => !organiser.test(l) && !l.includes('word === "membre" ?')).map((l) => `${f}: ${l}`))
    expect(found).toEqual([])
  })

  it("would catch a new one, and skips comments and the convention's name", () => {
    expect(hardCoded("<p>Merci à nos bénévoles</p>")).toHaveLength(1)
    expect(hardCoded('const a = "Équipe bénévole"')).toHaveLength(1)
    expect(hardCoded("// un bénévole\n/* des\nbénévoles */\n<a>convention des bénévoles</a>")).toEqual([])
  })
})
