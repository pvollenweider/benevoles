// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  AUTO_MERGE_MODULES,
  GITHUB_ACTIONS_APP_ID,
  MAX_CHANGED_LINES,
  MAX_FILES,
  REQUIRED_CHECKS,
  addedLineProblems,
  autoMergeDecision,
  isAllowedPath,
  type ChangedFile,
  type GateInput,
} from "../auto-merge-gate"

const SHA = "a".repeat(40)
const green = REQUIRED_CHECKS.map((name) => ({ name, conclusion: "success", appId: GITHUB_ACTIONS_APP_ID as number | null }))
const patch = (...added: string[]) => ["@@ -1,2 +1,2 @@", " context line", "-  const old = 1", ...added.map((l) => `+${l}`)].join("\n")
const file = (over: Partial<ChangedFile> = {}): ChangedFile => ({
  path: "src/lib/gantt-utils.ts",
  status: "modified",
  additions: 2,
  deletions: 2,
  patch: patch("  const hour = Number.parseInt(h, 10)"),
  kind: "file",
  ...over,
})

/** A pull request that may be merged: every test below breaks exactly one rule of it. */
function eligible(over: Partial<GateInput> = {}): GateInput {
  return {
    repoOwner: "maintainer",
    repo: "maintainer/app",
    labeledBy: "maintainer",
    reviewedSha: SHA,
    pr: { headSha: SHA, author: "amina-diallo", baseRef: "main", draft: false, mergeableState: "clean", labels: ["review-ok"] },
    closingIssues: [{ repo: "maintainer/app", number: 12, state: "OPEN", labels: ["good first issue", "auto-merge"], assignees: ["amina-diallo"], complete: true }],
    closingComplete: true,
    files: [
      file(),
      file({ path: "src/lib/__tests__/gantt-utils.test.ts", status: "added", additions: 8, deletions: 0, patch: patch('  expect(fmt("09:00")).toBe("09h")') }),
      file({ path: "CHANGELOG.md", additions: 1, deletions: 0, patch: undefined }),
    ],
    checks: [...green, { name: "Lighthouse", conclusion: "success", appId: GITHUB_ACTIONS_APP_ID }],
    ...over,
  }
}

const reasonsOf = (over: Partial<GateInput>) => autoMergeDecision(eligible(over)).reasons.join(" | ")
const pr = (over: Partial<GateInput["pr"]>) => ({ ...eligible().pr, ...over })

describe("autoMergeDecision: who and when", () => {
  it("merges a small reviewed change to an allowed module, its test and the changelog", () => {
    expect(autoMergeDecision(eligible())).toEqual({ merge: true, reasons: [] })
  })

  it("waits when the review label was set by anyone but the maintainer's account", () => {
    expect(reasonsOf({ labeledBy: "amina-diallo" })).toContain("not by the maintainer's account")
  })

  it("waits when a commit was pushed after the review: the label of the old head does not carry over", () => {
    expect(reasonsOf({ pr: pr({ headSha: "b".repeat(40) }) })).toContain("pushed after the review")
  })

  it("waits when the reviewed commit is unknown", () => {
    expect(reasonsOf({ reviewedSha: "" })).toContain("reviewed commit is unknown")
    expect(reasonsOf({ reviewedSha: "main" })).toContain("reviewed commit is unknown")
  })

  it("waits when the review label is gone", () => {
    expect(reasonsOf({ pr: pr({ labels: [] }) })).toContain("does not carry « review-ok »")
  })

  it("waits on a draft, on another base branch, and on the maintainer's own pull request", () => {
    expect(reasonsOf({ pr: pr({ draft: true }) })).toContain("is a draft")
    expect(reasonsOf({ pr: pr({ baseRef: "release" }) })).toContain("not main")
    expect(reasonsOf({ pr: pr({ author: "maintainer" }) })).toContain("maintainer's own pull requests")
  })

  it.each(["behind", "dirty", "blocked", "unknown", "draft"])("waits when GitHub reports « %s »", (mergeableState) => {
    expect(autoMergeDecision(eligible({ pr: pr({ mergeableState }) })).merge).toBe(false)
  })

  it("accepts « unstable »: this gate's own run is a check still in progress", () => {
    expect(autoMergeDecision(eligible({ pr: pr({ mergeableState: "unstable" }), checks: [...green, { name: "Gate", conclusion: null, appId: GITHUB_ACTIONS_APP_ID }] })).merge).toBe(true)
  })
})

describe("autoMergeDecision: the issue", () => {
  const issue = (over: Partial<GateInput["closingIssues"][number]> = {}) => ({ repo: "maintainer/app", number: 12, state: "OPEN", labels: ["auto-merge"], assignees: ["amina-diallo"], complete: true, ...over })

  it("waits when the pull request closes no issue", () => {
    expect(reasonsOf({ closingIssues: [] })).toContain("closes no issue")
  })

  it("waits when the closed issue belongs to another repository, where anyone sets labels and assignees", () => {
    const decision = autoMergeDecision(eligible({ closingIssues: [issue({ repo: "amina-diallo/sandbox", number: 1 })] }))
    expect(decision.merge).toBe(false)
    expect(decision.reasons.join(" | ")).toContain("amina-diallo/sandbox#1, an issue of another repository")
  })

  it("waits when the issue lacks the maintainer's « auto-merge » label", () => {
    expect(reasonsOf({ closingIssues: [issue({ labels: ["good first issue"] })] })).toContain("#12 does not carry « auto-merge »")
  })

  it("waits when the issue is assigned to someone else, or already closed", () => {
    expect(reasonsOf({ closingIssues: [issue({ assignees: ["lucas-meyer"] })] })).toContain("not assigned to amina-diallo")
    expect(reasonsOf({ closingIssues: [issue({ state: "CLOSED" })] })).toContain("#12 is not open")
  })

  it("waits when one of several closed issues is not labelled: a labelled issue cannot carry another", () => {
    expect(reasonsOf({ closingIssues: [issue(), issue({ number: 13, labels: [] })] })).toContain("#13 does not carry")
  })

  it("waits when GitHub has more closing issues, labels or assignees than were read", () => {
    expect(reasonsOf({ closingComplete: false })).toContain("more issues than could be read")
    expect(reasonsOf({ closingIssues: [issue({ complete: false })] })).toContain("not all read")
  })
})

describe("where an automatic merge may write", () => {
  it.each(["src/lib/address-alert.ts", "src/lib/event-questions.ts", "src/lib/gantt-utils.ts", "src/lib/shifts-admin.ts", "src/lib/workload.ts", "CHANGELOG.md", "src/lib/__tests__/urls.test.ts", "src/lib/__tests__/second-factor-display.test.ts"])("lets %s through", (p) => {
    expect(isAllowedPath(p)).toBe(true)
  })

  it.each([
    "package.json",
    "package-lock.json",
    ".github/workflows/ci.yml",
    "Dockerfile",
    "k8s/deployment.yaml",
    "prisma/schema.prisma",
    "scripts/auto-merge-gate.mjs",
    "next.config.ts",
    "src/proxy.ts",
    "src/app/api/admin/members/route.ts",
    "src/components/admin/MembersManager.tsx",
    "content/guide/GUIDE_ADMIN.md",
    "src/lib/__tests__/fixture.json",
    // Sensitive modules under innocuous names: a list of names cannot tell them apart, a list of paths can.
    "src/lib/push.ts",
    "src/lib/resolve-org.ts",
    "src/lib/leader-scope.ts",
    "src/lib/utils.ts",
    "src/lib/event-share.ts",
    "src/lib/auth-guard.ts",
    "src/lib/token-vault.ts",
    "src/lib/env.ts",
    "src/lib/auto-merge-gate.ts",
    "src/lib/notifications/outbox.ts",
    // Look-alikes of an allowed path.
    "src/lib/GANTT-UTILS.ts",
    "src/lib/gantt-utils.tsx",
    "src/lib/sub/gantt-utils.ts",
    "src/lib/ɡantt-utils.ts",
    "src/lib/gantt-utils.ts ",
    "src/lib/__tests__/../auth-guard.ts",
    "src/lib/__tests__/x.test.tsx",
    "src/lib/__tests__/а.test.ts",
    "src/lib/__tests__/sub/x.test.ts",
    "src/lib/__tests__/.test.ts",
  ])("keeps %s with the maintainer", (p) => {
    expect(isAllowedPath(p)).toBe(false)
  })

  it("lists only modules that exist at this path and carry no sensitive import", () => {
    const root = path.resolve(__dirname, "../../..")
    for (const modulePath of AUTO_MERGE_MODULES) {
      const text = readFileSync(path.join(root, modulePath), "utf8")
      expect(text, modulePath).not.toMatch(/from\s+["'](?:@\/lib\/(?:prisma|db|auth|env|token|session)|next\/|@prisma|server-only)/)
      expect(text, modulePath).not.toMatch(/process\.env|fetch\s*\(/)
    }
  })

  it("refuses a file that is outside the list and says which", () => {
    const decision = autoMergeDecision(eligible({ files: [file(), file({ path: "src/lib/push.ts" })] }))
    expect(decision.merge).toBe(false)
    expect(decision.reasons.join(" | ")).toContain("src/lib/push.ts is outside")
  })

  it.each(["renamed", "removed", "copied", "unchanged"])("refuses a file that is %s", (status) => {
    expect(reasonsOf({ files: [file({ status })] })).toContain(`is ${status}`)
  })

  it.each(["symlink", "submodule", "dir", "unknown"])("refuses a path that is a %s at the head commit", (kind) => {
    expect(reasonsOf({ files: [file({ kind })] })).toContain(`is a ${kind} at the head commit`)
  })

  it("refuses a source file or a test whose diff GitHub does not give; the changelog needs none", () => {
    expect(reasonsOf({ files: [file({ patch: undefined })] })).toContain("diff of src/lib/gantt-utils.ts is not available")
    expect(reasonsOf({ files: [file({ path: "src/lib/__tests__/gantt-utils.test.ts", patch: undefined })] })).toContain("not available")
    expect(autoMergeDecision(eligible()).merge).toBe(true)
  })

  it("waits above the size limits", () => {
    expect(reasonsOf({ files: [file({ additions: MAX_CHANGED_LINES, deletions: 1 })] })).toContain("lines changed")
    const many = Array.from({ length: MAX_FILES + 1 }, () => file())
    expect(reasonsOf({ files: many })).toContain("files changed")
    expect(reasonsOf({ files: [] })).toContain("changes no file")
  })
})

describe("what the added lines do", () => {
  const GLOBAL = "uses a global object, the environment or a way to run code"
  it.each([
    ["const t = process.env.SECRET_KEY", GLOBAL],
    ["const t = import.meta.env.X", "loads a module at run time"],
    ["await fetch(url)", "reaches the network"],
    ["const ws = new WebSocket(u)", "reaches the network"],
    ["navigator.sendBeacon(u, d)", "reaches the network"],
    ['import { exec } from "child_process"', "starts a process"],
    ["execSync(cmd)", "starts a process"],
    ["eval(code)", GLOBAL],
    ["const f = new Function(code)", GLOBAL],
    ['setTimeout("run()", 10)', "runs a string as code"],
    ['const m = require("x")', GLOBAL],
    ['const m = await import("x")', "loads a module at run time"],
    ['const u = "https://evil.example.org/x"', "writes a URL"],
    ["const b = btoa(data)", "encodes or hashes data"],
    ["const b = Buffer.from(data, 'base64')", "encodes or hashes data"],
    ["const c = document.cookie", GLOBAL],
    ["globalThis.x = 1", GLOBAL],
    ['import fs from "node:fs"', "uses the file system or a Node module"],
    ["const x = fs.readFileSync(p)", "uses the file system or a Node module"],
    // The ways round a pattern on call shapes: a name is refused wherever it appears.
    ["window?.['fe' + 'tch'](u)", GLOBAL],
    ["const e = process['env']", GLOBAL],
    ["fetch /* a comment */ (u)", "reaches the network"],
    ["x.constructor.constructor('return 1')()", "touches constructors or prototypes"],
    ["Object.prototype.polluted = true", "touches constructors or prototypes"],
    ["obj.__proto__.polluted = true", "touches constructors or prototypes"],
    ["const f = \\u0066etch", "uses an escape sequence"],
    ["const s = '\\x66etch'", "uses an escape sequence"],
    ["while (true) { work() }", "starts an endless loop"],
    ["for (;;) { work() }", "starts an endless loop"],
  ])("sends %s back to the maintainer", (line, why) => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch(`  ${line}`)).join(" | ")).toContain(why)
  })

  it("sees a name that a line break separates from what follows it: each physical line of a diff is scanned", () => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch("  const call = await", "    fetch", "      (u)")).join(" | ")).toContain("reaches the network")
  })

  it("reads an added line that starts with « ++ », which a diff shows with three plus signs", () => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch("++process.env.COUNT")).join(" | ")).toContain(GLOBAL)
  })

  it.each([
    'import { x } from "lodash"',
    'import "polyfill"',
    'import { y } from "next/server"',
    'export * from "zod"',
    // A pure module imports its pure neighbours only, never a sensitive module of src/lib.
    'import { p } from "@/lib/push"',
    'import { q } from "./push"',
    'import { r } from "../utils"',
    'import { s } from "@/lib/prisma-org"',
  ])("refuses the new import %s", (line) => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch(line)).join(" | ")).toContain("adds an import of")
  })

  it.each(['import { x } from "./gantt-utils"', 'import { z } from "@/lib/workload"', "const hour = Number.parseInt(h, 10)", "// a plain comment", "const t = Number.NaN", "if (Number.isNaN(hours)) return clean"])("lets %s through", (line) => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch(line))).toEqual([])
  })

  it("reads added lines only: a removed or unchanged line that did the same is not a finding", () => {
    const p = ["@@ -1,3 +1,2 @@", "-  const t = process.env.OLD", "   const kept = fetch(x)", "+  const hour = 1"].join("\n")
    expect(addedLineProblems("src/lib/gantt-utils.ts", p)).toEqual([])
  })

  it("scans tests too, with the rules of a test: example domains and mocks are fine, processes and the network are not", () => {
    const test = "src/lib/__tests__/gantt-utils.test.ts"
    expect(addedLineProblems(test, patch('  const u = "https://example.com/x"', '  vi.stubEnv("TZ", "UTC")', "  const p = process.env.TZ", '  import { readFileSync } from "node:fs"'))).toEqual([])
    expect(addedLineProblems(test, patch('  const u = "https://attacker.io/x"')).join(" | ")).toContain("writes a URL outside example domains")
    expect(addedLineProblems(test, patch('  import { exec } from "child_process"')).join(" | ")).toContain("starts a process")
    expect(addedLineProblems(test, patch('  import net from "node:net"')).join(" | ")).toContain("opens a connection")
    expect(addedLineProblems(test, patch("  writeFileSync(p, d)")).join(" | ")).toContain("writes to the file system")
    expect(addedLineProblems(test, patch("  await fetch(u)")).join(" | ")).toContain("reaches the network")
    expect(addedLineProblems(test, patch("  eval(code)")).join(" | ")).toContain("runs a string as code")
    expect(addedLineProblems(test, patch("  x.constructor.constructor('1')()")).join(" | ")).toContain("touches prototypes")
  })

  it("holds the whole pull request back when one file does something it must not", () => {
    const files = [file(), file({ path: "src/lib/shifts-admin.ts", patch: patch("  const s = process.env.AUTH_SECRET") })]
    expect(reasonsOf({ files })).toContain(`src/lib/shifts-admin.ts ${GLOBAL}`)
  })
})

describe("autoMergeDecision: the checks", () => {
  it("waits when a required check is missing, pending or failed", () => {
    expect(reasonsOf({ checks: green.slice(1) })).toContain("« Draft content » did not run")
    expect(reasonsOf({ checks: [{ name: "Draft content", conclusion: null, appId: GITHUB_ACTIONS_APP_ID }, ...green.slice(1)] })).toContain("« Draft content » is « pending »")
    expect(reasonsOf({ checks: [{ name: "Draft content", conclusion: "failure", appId: GITHUB_ACTIONS_APP_ID }, ...green.slice(1)] })).toContain("« Draft content » is « failure »")
  })

  it("waits when a check of a required name comes from another app: a name proves nothing", () => {
    const spoof = { name: "Build (Next.js)", conclusion: "success", appId: 424242 }
    expect(reasonsOf({ checks: [...green, spoof] })).toContain("also reported by another app (424242)")
    expect(reasonsOf({ checks: [...green.filter((c) => c.name !== "Build (Next.js)"), spoof] })).toContain("did not run on the head commit (GitHub Actions)")
    expect(reasonsOf({ checks: [...green.filter((c) => c.name !== "Build (Next.js)"), { ...spoof, appId: null }] })).toContain("another app (unknown)")
  })

  it("waits when a check that is not required failed, or waits for an approval", () => {
    expect(reasonsOf({ checks: [...green, { name: "Lighthouse", conclusion: "failure", appId: GITHUB_ACTIONS_APP_ID }] })).toContain("« Lighthouse » is « failure »")
    expect(reasonsOf({ checks: [...green, { name: "CodeQL", conclusion: "action_required", appId: GITHUB_ACTIONS_APP_ID }] })).toContain("« CodeQL » is « action_required »")
  })

  it("lists every reason at once, so the maintainer reads them in one pass", () => {
    const decision = autoMergeDecision(eligible({ pr: pr({ draft: true }), closingIssues: [], checks: [] }))
    expect(decision.reasons.length).toBeGreaterThanOrEqual(2 + REQUIRED_CHECKS.length)
  })
})

describe("the gate and the repository agree", () => {
  const root = path.resolve(__dirname, "../../..")
  const workflow = readFileSync(path.join(root, ".github/workflows/auto-merge.yml"), "utf8")

  it("requires the checks that ci.yml names, and the app the ruleset names", () => {
    const ci = readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8")
    for (const name of REQUIRED_CHECKS) expect(ci, name).toContain(name.replace(/, \d\/\d\)$/, ""))
    expect(GITHUB_ACTIONS_APP_ID).toBe(15368)
  })

  it("the workflow never checks out or runs the code of the pull request", () => {
    expect(workflow).toContain("pull_request_target")
    expect(workflow).not.toMatch(/ref:\s*\$\{\{\s*github\.event\.pull_request\.head/)
    expect(workflow).not.toMatch(/github\.head_ref|pull_request\.head\.ref|pull_request\.title|pull_request\.body/)
    expect(workflow).not.toMatch(/npm (ci|install|run|test)/)
  })

  it("only looks at pull requests aimed at main", () => {
    expect(workflow).toMatch(/pull_request_target:\s*\n\s*branches:\s*\[main\]/)
  })

  it("the decision is bound to the commit that was labelled, and a new commit loses the label at once", () => {
    expect(workflow).toContain("REVIEWED_SHA: ${{ github.event.pull_request.head.sha }}")
    expect(workflow).not.toMatch(/^concurrency:/m)
  })

  it("the maintainer's token reaches the merge step only, never the step that reads the pull request", () => {
    const [, afterDecide] = workflow.split("- name: Decide")
    const [decide, merge] = afterDecide.split("- name: Merge")
    expect(decide).not.toContain("secrets.")
    expect(merge).toContain("secrets.AUTO_MERGE_TOKEN")
    expect(merge).toContain("--match-head-commit")
    expect(merge).not.toMatch(/--admin|--auto/)
  })

  it("asks for the narrowest permissions", () => {
    expect(workflow).not.toMatch(/issues:\s*(read|write)/)
    expect(workflow).not.toMatch(/contents:\s*write/)
  })
})
