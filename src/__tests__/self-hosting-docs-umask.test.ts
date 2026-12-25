// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

/**
 * The self-hosting pages are followed in one terminal. A bare « umask 077 » there would also apply
 * to the next `git checkout`: the application and the scheduled tasks, which do not run as root,
 * could no longer read their files (found on Ubuntu while testing the 3.0.0 migration). It belongs
 * in a subshell, around the one command that writes something secret.
 */
describe("self-hosting pages", () => {
  it.each(["docs/auto-hebergement.md", "docs/deploiement.md", "docs/migrer-vers-postgresql-19.md"])("%s never leaves a strict umask in the reader's terminal", (path) => {
    const blocks = [...readFileSync(path, "utf-8").matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1])
    expect(blocks.length).toBeGreaterThan(0)
    expect(blocks.flatMap((b) => b.split("\n")).filter((line) => /^\s*umask\b/.test(line))).toEqual([])
  })
})
