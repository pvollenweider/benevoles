// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import fs from "fs"
import path from "path"
import { describe, it, expect } from "vitest"

// /videos/<slug> (event-create-blank) redirects to the canonical /videos/<ID> (#644). Production
// answered 307, a temporary redirect: search engines then keep the alias as a URL of its own (#759).
describe("video slug alias redirect", () => {
  const page = fs.readFileSync(path.join(process.cwd(), "src/app/videos/[id]/page.tsx"), "utf-8")

  it("is permanent (308), not temporary", () => {
    // The slug alias and the former `?from=doc` (one redirect to the video's one URL).
    expect(page).toMatch(/if \(isSlug \|\| legacyFromDoc\) permanentRedirect\(/)
    // The only temporary one: an English address whose video is not translated yet (#1981).
    expect(page.match(/(?<![A-Za-z])redirect\([^\n]*/g)).toEqual(["redirect(`/videos/${french.id}`)"])
  })
})
