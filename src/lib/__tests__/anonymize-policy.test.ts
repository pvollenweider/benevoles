// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

// scripts/anonymize-dump.py reads scripts/anonymize-policy.json. A column the policy forgets would
// leave real data in a dump meant for developers' machines, so the policy is checked against
// prisma/schema.prisma here, and the script is run on small dumps that show it refuses what it
// cannot read.
const root = join(__dirname, "..", "..", "..")
const read = (f: string) => readFileSync(join(root, f), "utf8")
type Policy = { passthrough: string[]; drop: string[]; tables: Record<string, Record<string, string>> }
const policy = JSON.parse(read("scripts/anonymize-policy.json")) as Policy

const SCALARS = new Set(["String", "Int", "Boolean", "DateTime", "Json", "Float", "BigInt", "Bytes", "Decimal"])
type Column = { db: string; optional: boolean; field: string }
function schemaModels(): Map<string, Column[]> {
  const out = new Map<string, Column[]>()
  for (const m of read("prisma/schema.prisma").matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
    const cols: Column[] = []
    for (const raw of m[2].split("\n")) {
      const line = raw.trim()
      if (!line || line.startsWith("//") || line.startsWith("@@")) continue
      const [field, type] = line.split(/\s+/)
      if (!type || !SCALARS.has(type.replace(/\?$/, "").replace(/\[\]$/, ""))) continue
      cols.push({ field, db: /@map\("([^"]+)"\)/.exec(line)?.[1] ?? field, optional: type.endsWith("?") })
    }
    out.set(m[1], cols)
  }
  return out
}
const models = schemaModels()
const ACTIONS = new Set(["keep", "secret", "null", "first", "last", "fullname", "email", "phone", "password_hash", "empty_array"])

describe("anonymize-policy.json against prisma/schema.prisma", () => {
  it("names every model exactly once: kept with its columns, or dropped", () => {
    const named = [...Object.keys(policy.tables), ...policy.drop]
    expect(new Set(named).size).toBe(named.length)
    expect([...models.keys()].sort()).toEqual([...named].sort())
  })

  it.each([...models.keys()].filter((m) => !policy.drop.includes(m)))("%s: the policy lists exactly its columns, by database name", (name) => {
    expect(Object.keys(policy.tables[name]).sort()).toEqual(models.get(name)!.map((c) => c.db).sort())
  })

  it("uses known actions, and `null` only on an optional column", () => {
    for (const [table, cols] of Object.entries(policy.tables)) {
      for (const [col, action] of Object.entries(cols)) {
        expect(ACTIONS.has(action), `${table}.${col}: ${action}`).toBe(true)
        if (action === "null") expect(models.get(table)!.find((c) => c.db === col)!.optional, `${table}.${col} is required`).toBe(true)
      }
    }
  })

  it("never keeps a column that looks like a token, a hash that opens an account, or a secret", () => {
    // Hashes of public content (charterAcceptedHash, hash of a logo or a request) are not access.
    const KEEP_OK = new Set(["charterAcceptedHash", "hash", "requestHash", "inputHash", "termsHash", "shiftHash", "signalsFingerprint", "idempotencyKey", "addressHash", "recipientHashes"])
    // `code` is the share-link code of a group or a shift: whoever holds it can sign up.
    const risky = /token|secret|passwordhash|codehash|enc$|legacy$|^code$/i
    const kept = Object.entries(policy.tables).flatMap(([t, cols]) => Object.entries(cols).filter(([c, a]) => a === "keep" && risky.test(c) && !KEEP_OK.has(c)).map(([c]) => `${t}.${c}`))
    // Expiry dates and flags only resemble tokens.
    expect(kept.filter((k) => !/Expires|Version|Step|Dismissed|Issued|Enabled|At$|Count$/.test(k))).toEqual([])
  })

  it("sets to NULL every optional foreign key that pointed at a dropped table", () => {
    const schema = read("prisma/schema.prisma")
    const pointing: string[] = []
    for (const m of schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)) {
      for (const line of m[2].split("\n")) {
        const r = /^\s*\w+\s+(\w+)(\?)?\s+@relation\(.*?fields:\s*\[(\w+)\]/.exec(line)
        if (r && policy.drop.includes(r[1]) && !policy.drop.includes(m[1])) {
          expect(r[2], `${m[1]}.${r[3]} requires a dropped table`).toBe("?")
          const db = models.get(m[1])!.find((c) => c.field === r[3])!.db
          expect(policy.tables[m[1]][db], `${m[1]}.${db}`).toBe("null")
          pointing.push(`${m[1]}.${db}`)
        }
      }
    }
    expect(pointing.length).toBeGreaterThan(0)
  })
})

describe("scripts/anonymize-dump.py", () => {
  const dir = mkdtempSync(join(tmpdir(), "anon-"))
  const script = join(root, "scripts", "anonymize-dump.py")
  const columns = (table: string) => Object.keys(policy.tables[table]).map((c) => (/^[a-z_]+$/.test(c) && c !== "values" ? c : `"${c}"`)).join(", ")
  function run(name: string, dump: string) {
    const input = join(dir, `${name}.sql`)
    const output = join(dir, `${name}.out.sql`)
    writeFileSync(input, dump)
    const r = spawnSync("python3", [script, input, output], { encoding: "utf8" })
    return { status: r.status, stderr: r.stderr, stdout: r.stdout, input, output, out: existsSync(output) ? readFileSync(output, "utf8") : null }
  }
  const row = (table: string, values: Record<string, string>) => Object.keys(policy.tables[table]).map((c) => values[c] ?? "\\N").join("\t")
  const volunteer = (id: string, extra: Record<string, string> = {}) => row("Volunteer", { id, organizationId: "org1", firstName: "Jeanne", lastName: "Vraie", email: "jeanne@vraie.org", phone: "079 111 22 33", notes: "allergique", birthDate: "1980-01-01", availabilityNote: "pas le lundi", orgLinkTokenHash: "realhash", orgLinkTokenEnc: "realenc", orgLinkTokenLegacy: "realclear", active: "t", createdAt: "2026-01-01", updatedAt: "2026-01-01", ...extra })
  const copy = (table: string, rows: string[]) => `COPY public."${table}" (${columns(table)}) FROM stdin;\n${rows.join("\n")}${rows.length ? "\n" : ""}\\.\n\n`

  it("replaces names, contact data, free text and every token of a volunteer, keeping NULL as NULL", () => {
    const r = run("volunteer", copy("Volunteer", [volunteer("v1"), volunteer("v2", { phone: "\\N", orgLinkTokenHash: "\\N" })]))
    expect(r.status).toBe(0)
    for (const real of ["Jeanne", "Vraie", "jeanne@vraie.org", "079 111", "allergique", "1980-01-01", "pas le lundi", "realhash", "realenc", "realclear"]) expect(r.out).not.toContain(real)
    const lines = r.out!.split("\n").filter((l) => l.startsWith("v"))
    const header = Object.keys(policy.tables.Volunteer)
    const cell = (l: string, c: string) => l.split("\t")[header.indexOf(c)]
    expect(cell(lines[0], "email")).toBe("anon-v1@example.test")
    expect(cell(lines[0], "notes")).toBe("\\N")
    expect(cell(lines[1], "phone")).toBe("\\N")
    expect(cell(lines[1], "orgLinkTokenHash")).toBe("\\N")
    expect(cell(lines[0], "orgLinkTokenHash")).not.toBe(cell(lines[1], "orgLinkTokenEnc"))
    expect(cell(lines[0], "createdAt")).toBe("2026-01-01")
  })

  it("is deterministic and never touches the input", () => {
    const dump = copy("Volunteer", [volunteer("v1")])
    const a = run("det-a", dump)
    const b = run("det-b", dump)
    expect(a.out).toBe(b.out)
    expect(readFileSync(a.input, "utf8")).toBe(dump)
  })

  it("drops every row of a dropped table, with its COPY frame kept", () => {
    const r = run("drop", `COPY public."PushSubscription" (id, "volunteerId", endpoint, auth, p256dh, "createdAt") FROM stdin;\np1\tv1\thttps://push.example/x\tsecretauth\tkey\t2026-01-01\n\\.\n`)
    expect(r.status).toBe(0)
    expect(r.out).not.toContain("secretauth")
    expect(r.out).toContain('COPY public."PushSubscription"')
  })

  it("refuses a table the policy does not name, and writes nothing", () => {
    const r = run("unknown-table", `COPY public."BrandNew" (id, email) FROM stdin;\nx\ta@b.c\n\\.\n`)
    expect(r.status).toBe(2)
    expect(r.stderr).toContain('table "BrandNew" is not in the policy')
    expect(r.out).toBeNull()
    expect(existsSync(r.output + ".partial")).toBe(false)
  })

  it("refuses a column the policy does not name", () => {
    const cols = columns("Volunteer") + ', "socialSecurityNumber"'
    const r = run("unknown-column", `COPY public."Volunteer" (${cols}) FROM stdin;\n\\.\n`)
    expect(r.status).toBe(2)
    expect(r.stderr).toContain("socialSecurityNumber")
    expect(r.out).toBeNull()
  })

  it("refuses INSERT statements, a COPY without column names, another schema and a short row", () => {
    expect(run("insert", `INSERT INTO public."Volunteer" VALUES ('v1');\n`).status).toBe(2)
    expect(run("nocols", `COPY public."Volunteer" FROM stdin;\nv1\n\\.\n`).status).toBe(2)
    expect(run("schema", `COPY other."Volunteer" (id) FROM stdin;\nv1\n\\.\n`).status).toBe(2)
    const short = run("short", copy("Volunteer", ["v1\tonly-two"]))
    expect(short.status).toBe(2)
    expect(short.out).toBeNull()
  })

  it("passes the migration history through unchanged", () => {
    const dump = `COPY public._prisma_migrations (id, checksum, finished_at, migration_name) FROM stdin;\nm1\tabc\t2026-01-01\t20260101_init\n\\.\n`
    expect(run("migrations", dump).out).toBe(dump)
  })

  it("is run by python3 with no argument list change: usage on a wrong call", () => {
    const r = spawnSync("python3", [script], { encoding: "utf8" })
    expect(r.status).toBe(1)
    expect(execFileSync("python3", ["-c", "print(1)"], { encoding: "utf8" }).trim()).toBe("1")
  })
})
