// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { LIVE_STATUSES } from "@/lib/registration-capacity"

// #1890: the live set (a registration that still exists for the volunteer) is defined once, in
// registration-capacity.ts. A copy elsewhere silently misses the next status added to it (#1789
// was such a miss).
const ROOT = join(process.cwd(), "src")

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return ["__tests__", "__integration__", "generated"].includes(name) ? [] : files(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

describe("registration status sets have one source (#1890)", () => {
  it("no source file spells out the live set but registration-capacity.ts", () => {
    const live = new Set<string>(LIVE_STATUSES)
    const copies: string[] = []
    for (const f of files(ROOT)) {
      if (f.endsWith("registration-capacity.ts")) continue
      for (const m of readFileSync(f, "utf-8").matchAll(/\[\s*("[a-z_]+"(?:\s*,\s*"[a-z_]+")*)\s*,?\s*\]/g)) {
        const items = [...m[1].matchAll(/"([a-z_]+)"/g)].map((x) => x[1])
        if (items.length === live.size && items.every((s) => live.has(s))) copies.push(relative(ROOT, f))
      }
    }
    expect(copies).toEqual([])
  })

  it("the live set is the one the capacity rules extend", () => {
    expect([...LIVE_STATUSES].sort()).toEqual(["active", "offered", "requested", "waiting"])
  })
})
