// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import fs from "node:fs"
import path from "node:path"

// The production image copies the Prisma CLI's node_modules over the app's (Dockerfile, stage
// prisma-cli). That tree must come from a lockfile, or each build resolves the CLI's transitive
// dependencies afresh and puts whatever it found into the runtime image.
const root = path.join(__dirname, "..", "..", "..")
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf-8")
const cli = JSON.parse(read("docker/prisma-cli/package.json")) as { dependencies: Record<string, string> }
const lock = JSON.parse(read("docker/prisma-cli/package-lock.json")) as { packages: Record<string, { version?: string; integrity?: string; resolved?: string }> }
const app = JSON.parse(read("package.json")) as { dependencies: Record<string, string> }

describe("the Prisma CLI of the production image", () => {
  it("installs from its lockfile, never from a bare `npm install`", () => {
    const stage = read("Dockerfile").split("FROM ").find((s) => s.includes("AS prisma-cli")) ?? ""
    expect(stage).toContain("COPY docker/prisma-cli/package.json docker/prisma-cli/package-lock.json")
    expect(stage).toMatch(/RUN npm ci\b/)
    expect(stage).not.toMatch(/npm install/)
  })

  it("is pinned to one exact version, locked at that version", () => {
    const pinned = cli.dependencies.prisma
    expect(pinned).toMatch(/^\d+\.\d+\.\d+$/)
    expect(lock.packages["node_modules/prisma"]?.version).toBe(pinned)
  })

  // Prisma 7.10.1 pins effect 3.20.0 exactly, below the fix for a ReDoS in Schema.TemplateLiteral
  // (GHSA, fixed in 3.22.1). The override lifts it; `migrate deploy` was run with it.
  it("locks effect at the version that fixes the Schema.TemplateLiteral ReDoS", () => {
    const [major, minor, patch] = (lock.packages["node_modules/effect"]?.version ?? "0.0.0").split(".").map(Number)
    expect(major).toBe(3)
    expect(minor > 22 || (minor === 22 && patch >= 1)).toBe(true)
  })

  it("is the major.minor the app builds against", () => {
    const [major, minor] = cli.dependencies.prisma.split(".")
    expect(app.dependencies.prisma).toMatch(new RegExp(`^\\^${major}\\.${minor}\\.`))
  })

  it("locks every package with a registry address and an integrity hash", () => {
    const entries = Object.entries(lock.packages).filter(([name]) => name !== "")
    expect(entries.length).toBeGreaterThan(10)
    for (const [name, pkg] of entries) {
      expect(pkg.resolved, name).toMatch(/^https:\/\/registry\.npmjs\.org\//)
      expect(pkg.integrity, name).toMatch(/^sha512-/)
    }
  })
})
