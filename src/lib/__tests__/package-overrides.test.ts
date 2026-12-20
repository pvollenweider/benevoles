// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// #1876: every npm override has a recorded reason in docs/maintenance.md, so none outlives its
// advisory unnoticed; and no unused runtime dependency sits in the image.
const read = (f: string) => readFileSync(join(process.cwd(), f), "utf-8")
const pkg = JSON.parse(read("package.json")) as {
  dependencies: Record<string, string>
  devDependencies: Record<string, string>
  overrides: Record<string, string | Record<string, string>>
}

function section(doc: string): string {
  const start = doc.indexOf("## Dépendances forcées (`overrides`)")
  expect(start, "section missing from docs/maintenance.md").toBeGreaterThanOrEqual(0)
  const rest = doc.slice(start + 1)
  const end = rest.indexOf("\n## ")
  return end < 0 ? rest : rest.slice(0, end)
}

describe("npm overrides (#1876)", () => {
  const doc = section(read("docs/maintenance.md"))

  it("each override, nested ones included, has its line in docs/maintenance.md", () => {
    const keys = Object.entries(pkg.overrides).flatMap(([k, v]) =>
      typeof v === "string" ? [`\`${k}\``] : Object.keys(v).map((inner) => `\`${k}\` › \`${inner}\``),
    )
    expect(keys.length).toBeGreaterThan(0)
    for (const key of keys) expect(doc, key).toContain(key)
  })

  it("the table names no override that package.json no longer has", () => {
    const rows = [...doc.matchAll(/^\| (`[^|]+?) \|/gm)].map((m) => m[1])
    const known = new Set(Object.entries(pkg.overrides).flatMap(([k, v]) => [k, ...(typeof v === "string" ? [] : Object.keys(v))]))
    for (const row of rows) {
      for (const name of [...row.matchAll(/`([^`]+)`/g)].map((m) => m[1])) expect(known, `${name} in ${row}`).toContain(name)
    }
  })
})

describe("runtime dependencies (#1876)", () => {
  it("resend is gone (mail goes through nodemailer), type packages are dev-only", () => {
    expect(pkg.dependencies).not.toHaveProperty("resend")
    expect(Object.keys(pkg.dependencies).filter((d) => d.startsWith("@types/"))).toEqual([])
  })
})
