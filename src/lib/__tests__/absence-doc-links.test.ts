// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { slugifyHeading } from "@/lib/heading-anchors"
import { MEMBER_ABSENCE_DOC_LINK } from "@/lib/member-absence-copy"
import { ABSENCE_DOC_LINK } from "@/lib/volunteer-absence-copy"

/** The anchors /doc/<page> gives its headings, the way the doc renderer builds them. */
function headingAnchors(page: string): string[] {
  const markdown = readFileSync(path.join(process.cwd(), "content", "guide", `${page}.md`), "utf8")
  return markdown.split("\n").filter((line) => /^#{2,3} /.test(line)).map((line) => slugifyHeading(line.replace(/^#+ /, "")))
}

describe("absence help links land on their guide section", () => {
  // Regression: the organiser's link pointed at « labsence-dun », the heading's anchor is
  // « l-absence-d-un », so the page opened at its top instead of the section.
  it.each([
    ["organiser", MEMBER_ABSENCE_DOC_LINK],
    ["volunteer", ABSENCE_DOC_LINK],
  ])("%s link", (_who, link) => {
    const match = /^\/doc\/([a-z0-9-]+)#([a-z0-9-]+)$/.exec(link)
    expect(match).not.toBeNull()
    expect(headingAnchors(match![1])).toContain(match![2])
  })
})
