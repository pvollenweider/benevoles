// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchTimes } from "../spoken-time-answer"
import { globSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { teamNameOf } from "../team-name"

describe("teamNameOf", () => {
  it("is the association's own name, « l'équipe » when it is unknown", () => {
    expect(teamNameOf(" Les Amis du Parc ", "l'équipe")).toBe("Les Amis du Parc")
    for (const none of [null, undefined, "", "  "]) expect(teamNameOf(none, frenchTimes("team"))).toBe("l'équipe")
  })
})

/** Volunteers know a club or a cause: their pages never say « l'organisation ». */
describe("the volunteers' pages", () => {
  const tsx = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx$/.test(f) && !f.includes("__tests__")).map((f) => join(dir, f))
  // The site's own pages speak to organisers.
  const SITE = /components\/public\/(signup\/|Blog|Content|Doc|Editorial|Features|Home|Landing|NotFound|Site|Video|Pricing|Release|Marketing|OrgUnavailable)/
  const texts = globSync("messages/fr/{,activity/}{emails,personal,public,shared,signup}/*.json").filter((f) => !f.endsWith("/org-unavailable.json"))
  const files = [
    ...["src/components/public", "src/app/my", "src/app/disponibilites", "src/app/passation", "src/app/mes-inscriptions", "src/app/remplacement", "src/app/ne-peux-pas", "src/app/waitlist", "src/app/confirmation"].flatMap(tsx),
    "src/components/AvailabilityForm.tsx", "src/components/PersonalLinkPanel.tsx", "src/app/[eventSlug]/EventPageClient.tsx",
    ...["cancel-deadline", "my-answers", "personal-link", "registration-series-copy", "replacement-call", "replacement-pool", "series-handover-page", "shift-info", "shift-swap-text", "signup-outcome", "signup-recap", "too-many-attempts", "volunteer-absence-copy", "volunteer-withdraw", "waitlist-copy"].map((f) => `src/lib/${f}.ts`),
    // Their texts in the catalogue (#648), but the page of an unavailable organisation.
    ...texts,
  ].filter((f) => !SITE.test(f))

  it("never say « l'organisation »", () => {
    expect(files.length).toBeGreaterThan(50)
    for (const view of ["personal/my-page", "signup/signup-form", "activity/public/event-page"]) expect(texts).toContain(`messages/fr/${view}.json`)
    const found = files.flatMap((f) => readFileSync(f, "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ""))
      .split("\n")
      .flatMap((line, i) => /l(['’]|&apos;)organisation/i.test(line.replace(/(^|\s)\/\/.*$/, "")) ? [`${f}:${i + 1}: ${line.trim()}`] : []))
    expect(found).toEqual([])
  })
})
