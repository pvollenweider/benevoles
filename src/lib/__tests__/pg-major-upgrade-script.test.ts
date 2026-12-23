// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

// The copy itself needs two real servers: it is rehearsed by hand before the production switch
// (docs/plan-migration-postgres-19.md, step 2). Here, fake docker and kubectl binaries check that
// the script touches nothing until it is told to, and refuses the dangerous starts.
const script = path.join(process.cwd(), "scripts/pg-major-upgrade.sh")

describe("scripts/pg-major-upgrade.sh", () => {
  let dir = ""
  const log = () => (existsSync(path.join(dir, "calls.log")) ? readFileSync(path.join(dir, "calls.log"), "utf8") : "")

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "pg-major-"))
    // Answers the version query from the container name (pg16, pg19), and « 1 » to anything else:
    // a target that already has one table.
    const fake = `#!/bin/sh
echo "$(basename "$0") $*" >> "${dir}/calls.log"
query=$(cat)
case "$query" in
  *server_version_num*) case "$*" in *pg19*) echo 190000 ;; *) echo 160016 ;; esac ;;
  *) echo 1 ;;
esac
[ -n "$SILENT" ] || echo "pg-major-upgrade: done"
`
    for (const name of ["docker", "kubectl"]) {
      writeFileSync(path.join(dir, name), fake)
      chmodSync(path.join(dir, name), 0o755)
    }
  })
  beforeEach(() => rmSync(path.join(dir, "calls.log"), { force: true }))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  const run = (env: Record<string, string>) =>
    spawnSync("bash", [script], { encoding: "utf8", input: "", env: { NODE_ENV: "test", PATH: `${dir}:${process.env.PATH}`, ...env } })

  it("only explains itself without APPLY=1, and calls no server", () => {
    const result = run({ FROM: "docker:pg16", TO: "docker:pg19" })
    expect(result.status).toBe(0)
    expect(result.stdout).toContain("Simulation : rien n'est lu ni écrit.")
    expect(log()).toBe("")
  })

  it.each([
    ["a missing server", { FROM: "docker:pg16" }, "FROM et TO doivent valoir"],
    ["a server without its kind", { FROM: "pg16", TO: "docker:pg19" }, "FROM et TO doivent valoir"],
    // Both servers match the Deployment's selector: exec could land on the wrong one.
    ["a Deployment instead of a pod", { FROM: "kube:deploy/postgres", TO: "kube:pod/postgres-19-x", KUBE_CONTEXT: "default", KEEP_DIR: "/tmp" }, "FROM et TO doivent valoir"],
    ["the same server twice", { FROM: "docker:pg16", TO: "docker:pg16" }, "le même serveur"],
    ["a cluster without a context", { FROM: "kube:pod/postgres-x", TO: "kube:pod/postgres-19-x" }, "KUBE_CONTEXT est obligatoire"],
    ["a cluster without a kept copy", { FROM: "kube:pod/postgres-x", TO: "kube:pod/postgres-19-x", KUBE_CONTEXT: "default" }, "KEEP_DIR est obligatoire"],
  ])("refuses %s before any call", (_, env, message) => {
    const result = run({ ...env, APPLY: "1" })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(message)
    expect(log()).toBe("")
  })

  it("refuses to go back to an older major version", () => {
    const result = run({ FROM: "docker:pg19", TO: "docker:pg16", APPLY: "1" })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("version majeure plus récente")
    expect(log()).not.toMatch(/pg_dump|pg_restore/)
  })

  it("refuses a target that is not empty, before any dump", () => {
    const result = run({ FROM: "docker:pg16", TO: "docker:pg19", APPLY: "1" })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain("n'est pas vide")
    expect(log()).not.toMatch(/pg_dump|pg_restore/)
  })

  // kubectl can exit 0 without having passed its input on: only the marker proves the command ran.
  it("stops when a remote command does not confirm its end", () => {
    const result = run({ FROM: "docker:pg16", TO: "docker:pg19", APPLY: "1", SILENT: "1" })
    expect(result.status).toBe(1)
    expect(log()).not.toMatch(/pg_dump|pg_restore/)
    // Nothing but the marker's own helper, the digest, the copy out and the cleanup talks to a server.
    const text = readFileSync(script, "utf8")
    expect(text.match(/^\s*(?:&& )?in_server .*$/gm)?.map((l) => l.trim().split(" ").slice(2, 4).join(" "))).toEqual(["sh -c", "rm -f", "sha256sum \"$REMOTE_DUMP\"", "cat \"$REMOTE_DUMP\""])
  })

  it("restores all or nothing, and never shows the statements that carry password hashes", () => {
    const text = readFileSync(script, "utf8")
    expect(text).toContain("set -euo pipefail")
    expect(text).toContain("pg_restore --exit-on-error --single-transaction")
    expect(text).toContain("ON_ERROR_STOP=1")
    expect(text).toMatch(/\} \| sql "\$TO" >\/dev\/null 2>&1 \|\| fail/)
  })
})
