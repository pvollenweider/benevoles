// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"

const read = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8")

// A three-way merge of an old working copy (#676) once silently dropped the isolated e2e stacks
// from the Makefile and the ignore rule for their env files. Both are infrastructure several
// workflows rely on (#581), so their absence must fail loudly.
describe("repository configuration guard", () => {
  it("keeps the isolated e2e stacks in the Makefile (#581)", () => {
    const makefile = read("Makefile")
    expect(makefile).toMatch(/^E2E_SLOT \?= 0$/m)
    expect(makefile).toMatch(/E2E_ENV_FILE := /)
    expect(makefile).toMatch(/^e2e-setup: /m)
  })

  it("keeps every target defined once", () => {
    const targets = [...read("Makefile").matchAll(/^([a-z][a-z0-9-]*):(?!=)/gm)].map((m) => m[1])
    const duplicates = targets.filter((t, i) => targets.indexOf(t) !== i)
    expect(duplicates).toEqual([])
  })

  it("ignores the per-slot e2e env files, which hold generated secrets", () => {
    expect(read(".gitignore")).toMatch(/^\.env\.e2e\.\*$/m)
  })

  it("ignores every env file Next.js loads by itself, never the committed templates", () => {
    const ignored = (f: string) => {
      try {
        execFileSync("git", ["check-ignore", "-q", "--no-index", f], { stdio: "ignore" })
        return true
      } catch {
        return false
      }
    }
    for (const f of [".env", ".env.local", ".env.development", ".env.production", ".env.test", ".env.development.local", ".env.production.local"]) {
      expect(ignored(f), f).toBe(true)
    }
    for (const f of [".env.example", ".env.development.example"]) expect(ignored(f), f).toBe(false)
    // The image never receives any of them either.
    expect(read(".dockerignore")).toMatch(/^\.env\.\*$/m)
  })

  it("excludes assistant worktrees and the Next build output from test discovery", () => {
    const config = read("vitest.config.mts")
    expect(config).toContain('"**/.claude/**"')
    expect(config).toContain('"**/.next/**"')
  })

  it("checks the Node version before every development, test, type-check, build and lint script", () => {
    const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> }
    for (const name of ["predev", "pretest", "pretest:coverage", "pretypecheck", "prebuild", "prelint", "pretest:e2e"]) {
      expect(pkg.scripts[name], name).toContain("scripts/check-node-version.mjs")
    }
  })

  it("pins next-auth exactly while it is a prerelease", () => {
    const pkg = JSON.parse(read("package.json")) as { dependencies: Record<string, string> }
    const spec = pkg.dependencies["next-auth"]
    expect(spec, "next-auth dependency").toBeDefined()
    // A beta accepts the next betas with ^ or ~; they have no compatibility promise.
    if (spec.includes("-")) expect(spec, "a prerelease next-auth must be pinned").toMatch(/^\d+\.\d+\.\d+-/)
    const lock = JSON.parse(read("package-lock.json")) as { packages: Record<string, { version?: string }> }
    expect(lock.packages["node_modules/next-auth"]?.version).toBe(spec.replace(/^[~^]/, ""))
  })

  it("audits production dependencies in the required check job, after installing them", () => {
    const ci = read(".github/workflows/ci.yml")
    const checkJob = ci.match(/^  check:\n([\s\S]*?)(?=^  [a-z][a-z0-9-]*:\s*$)/m)?.[1] ?? ""
    expect(checkJob, "the check job is missing from ci.yml").not.toBe("")
    expect(checkJob).toContain("- name: Production dependencies have no high or critical advisory")
    // The script runs `npm audit --omit=dev` and fails on any high or critical advisory but the
    // dated exceptions of src/lib/audit-exceptions.ts; a bare npm audit would have no such list.
    expect(checkJob).toContain("run: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/check-prod-audit.mjs")
    expect(checkJob).not.toMatch(/run:\s*npm audit/)
    const script = read("scripts/check-prod-audit.mjs")
    expect(script).toContain('spawnSync("npm", ["audit", "--omit=dev", "--json"]')
    expect(script).toContain("auditVerdict(report, AUDIT_EXCEPTIONS, today)")
    const install = checkJob.indexOf("- name: Install dependencies")
    const audit = checkJob.indexOf("- name: Production dependencies have no high or critical advisory")
    expect(install, "Install dependencies is missing from the check job").toBeGreaterThanOrEqual(0)
    expect(audit, "the audit step must come after Install dependencies").toBeGreaterThan(install)
  })

  it("audits the image's Prisma CLI tree too, and Dependabot follows every build input (#1872)", () => {
    const ci = read(".github/workflows/ci.yml")
    const checkJob = ci.match(/^  check:\n([\s\S]*?)(?=^  [a-z][a-z0-9-]*:\s*$)/m)?.[1] ?? ""
    // The Dockerfile copies this tree over the image's node_modules from its own lockfile.
    expect(read("Dockerfile")).toContain("COPY docker/prisma-cli/package.json docker/prisma-cli/package-lock.json")
    expect(checkJob).toContain("scripts/check-prod-audit.mjs --dir docker/prisma-cli")
    expect(read("scripts/check-prod-audit.mjs")).toMatch(/spawnSync\("npm", \["audit", "--omit=dev", "--json"\], \{ cwd,/)
    const dependabot = read(".github/dependabot.yml")
    const entries = [...dependabot.matchAll(/- package-ecosystem: ([\w-]+)\n\s+directory: (\S+)/g)].map((m) => `${m[1]} ${m[2]}`)
    for (const entry of ["npm /", "npm /docker/prisma-cli", "docker /", "docker /k8s", "gomod /k8s/gandi-webhook", "docker /k8s/gandi-webhook", "docker-compose /", "github-actions /"]) {
      expect(entries, entry).toContain(entry)
    }
  })

  // #1888 step 1: CI fails on unused files and dependencies. Losing the step, or narrowing the
  // checked issue types, would let dead files and unused packages pile up again without a sound.
  it("runs knip in CI on files and dependencies (#1888)", () => {
    const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string>; devDependencies: Record<string, string> }
    expect(pkg.devDependencies.knip).toMatch(/^\d+\.\d+\.\d+$/)
    const included = pkg.scripts.knip.match(/--include (\S+)/)?.[1].split(",") ?? []
    expect(included).toEqual(expect.arrayContaining(["files", "dependencies", "unlisted", "binaries", "unresolved"]))
    expect(read(".github/workflows/ci.yml")).toMatch(/^\s+run: npm run knip$/m)
    const config = JSON.parse(read("knip.json")) as { entry: string[] }
    // Command-line scripts and video tools are entry points: without them knip reports them as unused.
    expect(config.entry).toEqual(expect.arrayContaining(["scripts/**/*.{ts,mjs,cjs}", "videos/tools/**/*.{ts,mjs}"]))
  })
})
