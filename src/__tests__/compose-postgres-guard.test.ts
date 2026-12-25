// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

/**
 * The guard of the Compose file's PostgreSQL 19 service: an update made without copying the
 * PostgreSQL 16 data must stop, never open an empty site (docs/migrer-vers-postgresql-19.md).
 */
const root = path.join(__dirname, "..", "..")
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8")

describe("scripts/compose-postgres-guard.sh", () => {
  let dir = ""
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "pg-guard-")) })
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

  const run = (has: { old?: boolean; new?: boolean }, env: Record<string, string> = {}) => {
    for (const k of ["old", "new"] as const) {
      fs.mkdirSync(path.join(dir, k), { recursive: true })
      if (has[k]) fs.writeFileSync(path.join(dir, k, "PG_VERSION"), k === "old" ? "16\n" : "19\n")
    }
    return spawnSync("sh", [path.join(root, "scripts/compose-postgres-guard.sh"), "started"], {
      encoding: "utf8",
      env: { NODE_ENV: "test", PATH: process.env.PATH ?? "", OLD_PGDATA: path.join(dir, "old"), PGDATA: path.join(dir, "new"), POSTGRES_ENTRYPOINT: "echo", ...env },
    })
  }

  it("stops when only the old data exists, and points to the procedure", () => {
    const r = run({ old: true })
    expect(r.status).toBe(1)
    expect(r.stdout).toBe("")
    expect(r.stderr).toContain("docs/migrer-vers-postgresql-19.md")
  })

  it("starts for a new installation, a migrated one, and the migration itself", () => {
    expect(run({}).stdout.trim()).toBe("started")
    expect(run({ old: true, new: true }).stdout.trim()).toBe("started")
    fs.rmSync(path.join(dir, "new"), { recursive: true })
    expect(run({ old: true }, { MIGRATION_POSTGRESQL_19: "1" }).stdout.trim()).toBe("started")
  })
})

describe("docker-compose.yml with PostgreSQL 19", () => {
  const compose = read("docker-compose.yml")

  it("goes through the guard, on its own volume, with the old one read-only", () => {
    expect(compose).toContain("image: postgres:19-alpine")
    expect(compose).toContain('entrypoint: ["sh", "/compose-postgres-guard.sh"]')
    expect(compose).toContain("- postgres19_data:/var/lib/postgresql\n")
    expect(compose).toContain("- postgres_data:/ancien-postgresql-16:ro")
    expect(compose).toContain("PGDATA: /var/lib/postgresql/19/docker")
  })

  it("is announced with a link to the procedure in the changelog and the hosting guide", () => {
    expect(read("CHANGELOG.md")).toContain("(docs/migrer-vers-postgresql-19.md)")
    expect(read("docs/auto-hebergement.md")).toContain("(migrer-vers-postgresql-19.md)")
  })
})
