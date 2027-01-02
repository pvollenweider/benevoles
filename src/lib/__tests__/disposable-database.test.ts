// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { assertDisposableDatabase, disposableDatabaseProblem } from "@/lib/disposable-database"

// #1874: test suites and seed scripts wipe data; a shell or .env still pointing at a shared
// database must be refused before anything is deleted.
describe("disposableDatabaseProblem", () => {
  it("accepts a database on this machine: local, port-forward, CI service, Docker host alias", () => {
    for (const host of ["localhost", "127.0.0.1", "[::1]", "host.docker.internal", "LOCALHOST"]) {
      expect(disposableDatabaseProblem(`postgresql://u:p@${host}:5432/benevoles_test`), host).toBeNull()
    }
  })

  it("refuses a remote host unless DISPOSABLE_DATABASE=1 says it may be wiped", () => {
    const url = "postgresql://u:p@db.example.org:5432/benevoles"
    expect(disposableDatabaseProblem(url)).toContain("« db.example.org »")
    expect(disposableDatabaseProblem(url, { DISPOSABLE_DATABASE: "true" })).not.toBeNull()
    expect(disposableDatabaseProblem(url, { DISPOSABLE_DATABASE: "1" })).toBeNull()
  })

  it("reads the parsed host: « localhost » in a password, a user or a query does not pass", () => {
    expect(disposableDatabaseProblem("postgresql://localhost:localhost@db.example.org/benevoles")).not.toBeNull()
    expect(disposableDatabaseProblem("postgresql://u:p@db.example.org/benevoles?host=localhost")).not.toBeNull()
    expect(disposableDatabaseProblem("postgresql://u:p@localhost.example.org/benevoles")).not.toBeNull()
  })

  it("refuses a missing or unparsable URL", () => {
    expect(disposableDatabaseProblem(undefined)).toContain("not set")
    expect(disposableDatabaseProblem("not a url")).toContain("not a valid URL")
  })

  it("assertDisposableDatabase names the caller in its error", () => {
    expect(() => assertDisposableDatabase("scripts/seed-demo.ts", "postgresql://u:p@db.example.org/x", {})).toThrow(/^scripts\/seed-demo\.ts refused: /)
    expect(() => assertDisposableDatabase("x", "postgresql://u:p@127.0.0.1/x", {})).not.toThrow()
  })
})

describe("every wiping script and the integration suite check the target first (#1874)", () => {
  const read = (f: string) => readFileSync(join(process.cwd(), f), "utf-8")

  it("the seed scripts call the guard before creating their client", () => {
    for (const f of ["seed-demo", "seed-demo-roster", "seed-demo-permanences", "seed-demo-day-of", "e2e-seed-release-check"]) {
      const src = read(`scripts/${f}.ts`)
      const guard = src.indexOf(`assertDisposableDatabase("scripts/${f}.ts")`)
      expect(guard, f).toBeGreaterThan(0)
      // The demo seeds make theirs through scripts/demo-texts.ts (demoClient).
      const client = src.search(/new PrismaClient\(|= demoClient\(\)/)
      expect(client, f).toBeGreaterThan(0)
      expect(guard, f).toBeLessThan(client)
    }
    expect(read("scripts/seed-video-attendance.ts")).toContain('assertDisposableDatabase("scripts/seed-video-attendance.ts")')
  })

  it("the integration config runs the guard before every file", () => {
    expect(read("vitest.integration.config.mts")).toContain('setupFiles: ["src/__integration__/setup-disposable-database.ts"]')
    const setup = read("src/__integration__/setup-disposable-database.ts")
    expect(setup).toContain('assertDisposableDatabase("Integration tests")')
    expect(setup).toMatch(/process\.env\.CI[\s\S]*throw/)
  })
})
