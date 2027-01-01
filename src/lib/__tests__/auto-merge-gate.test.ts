// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  AUTO_MERGE_MODULES,
  BACKSLASH_IN_SPECIFIER,
  COMMENT_BEFORE_SPECIFIER,
  DYNAMIC_IMPORT,
  GITHUB_ACTIONS_APP_ID,
  MAX_CHANGED_LINES,
  MAX_FILES,
  REQUIRED_CHECKS,
  MAX_LINE_LENGTH,
  addedLineProblems,
  autoMergeDecision,
  importSpecifiers,
  isAllowedPath,
  newImportProblems,
  type ChangedFile,
  type GateInput,
} from "../auto-merge-gate"

const SHA = "a".repeat(40)
const green = REQUIRED_CHECKS.map((name) => ({ name, conclusion: "success", appId: GITHUB_ACTIONS_APP_ID as number | null }))
const patch = (...added: string[]) => ["@@ -1,2 +1,2 @@", " context line", "-  const old = 1", ...added.map((l) => `+${l}`)].join("\n")
const count = (p: string) => ({ added: p.split("\n").filter((l) => l.startsWith("+")).length, removed: p.split("\n").filter((l) => l.startsWith("-")).length })
const BASE_TEXT = 'import { a } from "./gantt-utils"\nexport const x = 1\n'
const file = (over: Partial<ChangedFile> = {}): ChangedFile => {
  const p = "patch" in over ? over.patch : patch("  const hour = Number.parseInt(h, 10)")
  const n = p === undefined ? { added: 1, removed: 0 } : count(p)
  return { path: "src/lib/gantt-utils.ts", status: "modified", additions: n.added, deletions: n.removed, patch: p, kind: "file", text: BASE_TEXT, baseText: BASE_TEXT, ...over }
}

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
      file({ path: "src/lib/__tests__/gantt-utils.test.ts", status: "added", patch: patch('  expect(fmt("09:00")).toBe("09h")'), baseText: "" }),
      file({ path: "CHANGELOG.md", patch: patch("- **Qualité du code** : un exemple, sans changement de comportement. <!-- interne -->"), text: undefined, baseText: undefined }),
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
  it.each(["src/lib/address-alert.ts", "src/lib/event-questions.ts", "src/lib/gantt-utils.ts", "src/lib/shifts-admin.ts", "CHANGELOG.md", "src/lib/__tests__/urls.test.ts", "src/lib/__tests__/second-factor-display.test.ts"])("lets %s through", (p) => {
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
    "src/lib/workload.ts",
    "src/lib/time-zone.ts",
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

  it("lists only modules whose whole import graph is pure: no environment, network, database or framework", () => {
    const root = path.resolve(__dirname, "../../..")
    const seen = new Set<string>()
    const visit = (rel: string) => {
      if (seen.has(rel) || !existsSync(path.join(root, rel))) return
      seen.add(rel)
      const text = readFileSync(path.join(root, rel), "utf8")
      expect(text, rel).not.toMatch(/process\.env|\bfetch\s*\(|from\s+["'](?:@\/lib\/(?:prisma|db|auth|env|token|session)|next\/|@prisma|server-only|node:)/)
      for (const spec of importSpecifiers(text)) {
        // The names of the languages; that file also reads one variable, for the tests.
        if (rel.startsWith("src/i18n/") && spec === "./locales") continue
        if (spec.startsWith("./")) visit(`${path.dirname(rel)}/${spec.slice(2)}.ts`)
        else if (spec.startsWith("@/lib/")) visit(`src/lib/${spec.slice("@/lib/".length)}.ts`)
        // Decided for #1981: which language to write in, and a clock in it. Pure, and never merged by this path themselves.
        else if (spec === "@/i18n/current" || spec === "@/i18n/clock") visit(`src/i18n/${spec.slice("@/i18n/".length)}.ts`)
        else if (rel.startsWith("src/i18n/")) throw new Error(`${rel} imports « ${spec} »`)
        else if (spec !== "nanoid") throw new Error(`${rel} imports « ${spec} »: the graph of a listed module imports nothing outside src/lib but nanoid (random identifiers, no network): decide before adding it`)
      }
    }
    for (const modulePath of AUTO_MERGE_MODULES) visit(modulePath)
    expect(seen.size).toBeGreaterThanOrEqual(AUTO_MERGE_MODULES.length)
  })

  it("refuses a file that is outside the list and says which", () => {
    const decision = autoMergeDecision(eligible({ files: [file(), file({ path: "src/lib/push.ts" })] }))
    expect(decision.merge).toBe(false)
    expect(decision.reasons.join(" | ")).toContain("src/lib/push.ts is outside")
  })

  it.each(["renamed", "removed", "copied", "unchanged", "changed"])("refuses a file that is %s", (status) => {
    expect(reasonsOf({ files: [file({ status })] })).toContain(`is ${status}`)
  })

  it.each(["symlink", "submodule", "dir", "unknown"])("refuses a path that is a %s at the head commit", (kind) => {
    expect(reasonsOf({ files: [file({ kind })] })).toContain(`is a ${kind} at the head commit`)
  })

  it("refuses a source file, a test or the changelog whose diff GitHub does not give", () => {
    expect(reasonsOf({ files: [file({ patch: undefined })] })).toContain("diff of src/lib/gantt-utils.ts is not available")
    expect(reasonsOf({ files: [file({ path: "src/lib/__tests__/gantt-utils.test.ts", patch: undefined })] })).toContain("not available")
    expect(reasonsOf({ files: [file({ path: "CHANGELOG.md", patch: undefined })] })).toContain("diff of CHANGELOG.md is not available")
    expect(autoMergeDecision(eligible()).merge).toBe(true)
  })

  it("reads the changelog in full too, and refuses HTML and script links in it", () => {
    const changelog = (...lines: string[]) => file({ path: "CHANGELOG.md", patch: patch(...lines), text: undefined, baseText: undefined })
    expect(reasonsOf({ files: [file(), changelog("- **Fix** : texte. <!-- interne -->", "- **Autre** : voir [le guide](/doc/admin#x).")] })).toBe("")
    expect(reasonsOf({ files: [file(), changelog('- **Fix** : <img src=x onerror=alert(1)>')] })).toContain("CHANGELOG.md adds an HTML tag")
    expect(reasonsOf({ files: [file(), changelog("- **Fix** : <!-- une autre balise -->")] })).toContain("adds an HTML tag")
    expect(reasonsOf({ files: [file(), changelog("- **Fix** : [clic](javascript:alert(1))")] })).toContain("link with a script scheme")
    expect(reasonsOf({ files: [file(), changelog("- **Fix** : [clic]( data:text/html,x)")] })).toContain("link with a script scheme")
    expect(reasonsOf({ files: [file(), changelog("[ref]: javascript:alert(1)")] })).toContain("link with a script scheme")
    expect(reasonsOf({ files: [file(), changelog("  [Ref]:   VBScript:msgbox(1)")] })).toContain("link with a script scheme")
    expect(reasonsOf({ files: [file(), changelog("[ref]: /doc/admin#x")] })).toBe("")
    expect(reasonsOf({ files: [file(), file({ path: "CHANGELOG.md", additions: 30, deletions: 0, patch: patch("- x"), text: undefined, baseText: undefined })] })).toContain("diff of CHANGELOG.md is incomplete")
    // A long prose line is normal in a changelog: the line limit is for code.
    expect(reasonsOf({ files: [file(), changelog(`- **Fix** : ${"mot ".repeat(300)}`)] })).toBe("")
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
    ['new SharedWorker("/worker.js")', "reaches the network"],
    ["new WebTransport(u)", "reaches the network"],
    ["new RTCPeerConnection(c)", "reaches the network"],
    ["new RTCDataChannel()", "reaches the network"],
    ["new WebSocketStream(u)", "reaches the network"],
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
    ['location.assign("/some-path")', GLOBAL],
    ["history.pushState(null, '', u)", GLOBAL],
    ["opener.postMessage(d, '*')", GLOBAL],
    ["await indexedDB.databases()", GLOBAL],
    ["new BroadcastChannel(n)", GLOBAL],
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
    ['const g = Object["con" + "structor"]("return this")()', "builds a name at run time or reads a property by a string"],
    ['const k = obj["key"]', "builds a name at run time or reads a property by a string"],
    ['const n = ["con", "structor"].join("")', "builds a name at run time or reads a property by a string"],
    ["const c = String.fromCharCode(99)", "builds a name at run time or reads a property by a string"],
    ["const t = this", "reaches an object it was not given"],
    ["Object.getPrototypeOf(x)", "reaches an object it was not given"],
    ["while (true) { work() }", "starts an endless loop"],
    ["for (;;) { work() }", "starts an endless loop"],
  ])("sends %s back to the maintainer", (line, why) => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch(`  ${line}`)).join(" | ")).toContain(why)
  })

  it.each(["const hour = Number.parseInt(h, 10)", "// a plain comment", "// the alert is raised again after the one of the day before", "const alertCount = alerts.length", "const t = Number.NaN", "if (Number.isNaN(hours)) return clean", "return list.map((x) => x * 2)", "const [a, b = \"00\"] = t.split(\":\")"])("lets %s through", (line) => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch(line))).toEqual([])
  })

  it("refuses an added line that ends with a backslash, in a module and in a test", () => {
    const tail = ["  const u = 'a\\"]
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch(...tail)).join(" | ")).toContain("backslash before a line break")
    expect(addedLineProblems("src/lib/__tests__/gantt-utils.test.ts", patch(...tail)).join(" | ")).toContain("backslash before a line break")
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch("  const re = /a\\/g"))).toEqual([])
    // A diff with CRLF line ends leaves a carriage return after the backslash.
    expect(addedLineProblems("src/lib/gantt-utils.ts", `@@ -1 +1 @@\n+  const u = 'a\\\r\n`).join(" | ")).toContain("backslash before a line break")
    // JavaScript also ends a line at CR, U+2028 and U+2029, in the middle of what a diff shows as one line.
    for (const mid of ["\r", "\u2028", "\u2029"]) {
      const text = `  const u = 'a\\${mid}b'`
      expect(addedLineProblems("src/lib/gantt-utils.ts", patch(text)).join(" | "), JSON.stringify(mid)).toContain("backslash before a line break")
      expect(addedLineProblems("src/lib/__tests__/gantt-utils.test.ts", patch(text)).join(" | "), JSON.stringify(mid)).toContain("backslash before a line break")
    }
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch("  const re = /\\d+\\s*/"))).toEqual([])
  })

  it("sees a name that a line break separates from what follows it: each physical line of a diff is scanned", () => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch("  const call = await", "    fetch", "      (u)")).join(" | ")).toContain("reaches the network")
  })

  it("reads an added line that starts with « ++ », which a diff shows with three plus signs", () => {
    expect(addedLineProblems("src/lib/gantt-utils.ts", patch("++process.env.COUNT")).join(" | ")).toContain(GLOBAL)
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
    for (const line of ['  const w = new Worker("./payload.js")', "  new SharedWorker(u)", "  importScripts(u)", "  WebAssembly.instantiate(b)", "  new Proxy(a, b)", "  Reflect.get(a, b)"]) {
      expect(addedLineProblems(test, patch(line)).join(" | "), line).toContain("starts a worker or loads code")
    }
    expect(addedLineProblems(test, patch("  eval(code)")).join(" | ")).toContain("runs a string as code")
    expect(addedLineProblems(test, patch('  const m = await vi.importActual("../push")')).join(" | ")).toContain("loads a module at run time")
    expect(addedLineProblems(test, patch('  vi.doMock("../push", () => ({}))')).join(" | ")).toContain("loads a module at run time")
    expect(addedLineProblems(test, patch('  vi.mock("../push", () => ({ sent: vi.fn() }))'))).toEqual([])
    expect(addedLineProblems(test, patch('  const g = Object["con" + "structor"]("return this")()')).join(" | ")).toContain("builds a name at run time")
    expect(addedLineProblems(test, patch("  x.constructor.constructor('1')()")).join(" | ")).toContain("touches prototypes")
  })

  it("holds the whole pull request back when one file does something it must not", () => {
    const files = [file(), file({ path: "src/lib/shifts-admin.ts", patch: patch("  const s = process.env.AUTH_SECRET") })]
    expect(reasonsOf({ files })).toContain(`src/lib/shifts-admin.ts ${GLOBAL}`)
  })
})

describe("the imports of the whole file", () => {
  const FILE = "src/lib/gantt-utils.ts"
  const base = 'import { a } from "./gantt-utils"\nimport { z } from "./staffing"\nexport const x = 1\n'
  const withNew = (...lines: string[]) => `${base}${lines.join("\n")}\n`

  it("reads every shape of import: one line, several lines, a comment before the specifier, side effects, re-exports", () => {
    expect(importSpecifiers('import { a } from "./a"')).toEqual(["./a"])
    expect(importSpecifiers('import {\n  a,\n  b,\n} from\n  "./multi"')).toEqual(["./multi"])
    // A comment between the keyword and the specifier is never written in real code: it is reported.
    expect(importSpecifiers('import { a } from /* why */ "./commented"')).toEqual([COMMENT_BEFORE_SPECIFIER])
    expect(importSpecifiers('import { a } from // why\n  "./line-comment"')).toEqual([COMMENT_BEFORE_SPECIFIER])
    expect(importSpecifiers('import /* why */ "./side"')).toEqual([COMMENT_BEFORE_SPECIFIER])
    expect(importSpecifiers('import "./side-effect"')).toEqual(["./side-effect"])
    expect(importSpecifiers('export * from "./all"\nexport { b } from "./named"')).toEqual(["./all", "./named"])
    expect(importSpecifiers('import type { T } from "./types"')).toEqual(["./types"])
    // Nothing is stripped: a mention in a comment counts as an import (the check errs toward refusing).
    expect(importSpecifiers('// import { a } from "./in-a-comment"\n/* import b from "./also" */\nconst s = 1')).toEqual(["./in-a-comment", "./also"])
    // Known false positive, accepted: a comment line that ends with « from » before another comment.
    expect(importSpecifiers("// see the file from\n// the start\nconst a = 1")).toEqual([COMMENT_BEFORE_SPECIFIER])
    expect(importSpecifiers("// see the file from\nconst a = 1")).toEqual([])
    expect(importSpecifiers("const s = 1")).toEqual([])
  })

  it.each([
    'import { x } from "lodash"',
    'import "polyfill"',
    'import { y } from "next/server"',
    'export * from "zod"',
    'import { p } from "@/lib/push"',
    'import { q } from "./push"',
    'import { r } from "../utils"',
    'import { s } from "@/lib/prisma-org"',
    'import { m } from\n  "@/lib/push"',
    'import { n } from /* x */ "@/lib/push"',
    'import {\n  a,\n} from\n// x\n"./push"',
  ])("refuses the new import %s, however it is written", (statement) => {
    expect(newImportProblems(FILE, withNew(statement), base).join(" | ")).toMatch(/adds an import of|has a comment between from or import/)
  })

  it("reads inputs of hundreds of thousands of characters in linear time, whatever repeats", () => {
    const started = performance.now()
    for (const unit of ["from // ", "from /* ", "import // ", "from /**/", "from ", "import ", "from \n", "/* from */ ", "from  "]) {
      importSpecifiers(unit.repeat(40000))
    }
    importSpecifiers(`from ${" ".repeat(150000)}!`)
    importSpecifiers(`${"from ".repeat(30000)}"./late"`)
    expect(performance.now() - started).toBeLessThan(2000)
  })

  it("reads a specifier up to the quote that opened it: an apostrophe inside a double-quoted name is part of the name", () => {
    expect(importSpecifiers(`import { p } from "./gantt-utils'/../push"`)).toEqual(["./gantt-utils'/../push"])
    expect(importSpecifiers(`import { p } from './gantt-utils"/../push'`)).toEqual(['./gantt-utils"/../push'])
    for (const text of [`import { p } from "./gantt-utils'/../push"`, `import { p } from './gantt-utils"/../push'`, `import "./gantt-utils'/../push"`]) {
      expect(newImportProblems(FILE, `${base}${text}\n`, base).join(" | "), text).toContain("adds an import of")
    }
    expect(importSpecifiers('import { a } from "./a"\nimport { b } from \'./b\'')).toEqual(["./a", "./b"])
    expect(importSpecifiers('import {} from ""')).toEqual([""])
    expect(newImportProblems(FILE, `${base}import {} from ""\n`, base).join(" | ")).toContain("adds an import of")
    // A backslash after an apostrophe inside a double-quoted name: a continuation the quote class used to miss.
    const hidden = `import { p } from "./gantt-utils'\\\n/../push"\n`
    expect(importSpecifiers(hidden)).toContain(BACKSLASH_IN_SPECIFIER)
    expect(newImportProblems(FILE, `${base}${hidden}`, base).join(" | ")).toContain("backslash in a module specifier")
  })

  it("refuses a dynamic import or import.meta wherever a line break or a comment puts the parenthesis", () => {
    for (const text of ['const m = await import("@/lib/push")', 'const m = await import\n  ("@/lib/push")', "const m = await import\n\n\t(x)", "const u = import\n.meta.url", "const u = import .meta.url"]) {
      expect(importSpecifiers(text), text).toContain(DYNAMIC_IMPORT)
      expect(newImportProblems(FILE, `${base}${text}\n`, base).join(" | "), text).toContain("has a dynamic import or import.meta")
    }
    // « import/**/(x) » is caught as a comment right after the keyword.
    expect(importSpecifiers("const m = import/**/(x)")).toContain(COMMENT_BEFORE_SPECIFIER)
    // A static import is not one, and the base file does not cover a new dynamic import.
    expect(importSpecifiers('import { a } from "./a"')).not.toContain(DYNAMIC_IMPORT)
    const baseWith = `${base}const m = import("./x")\n`
    expect(newImportProblems(FILE, `${baseWith}const n = import("./y")\n`, baseWith).join(" | ")).toContain("dynamic import")
  })

  it("refuses a specifier a backslash writes in two ways: a string continues on the next line after one", () => {
    const continued = 'import { p } from "@/lib/pu\\\nsh"\n'
    expect(continued).toContain("pu\\\nsh")
    expect(importSpecifiers(continued)).toContain(BACKSLASH_IN_SPECIFIER)
    expect(newImportProblems(FILE, `${base}${continued}`, base).join(" | ")).toContain("has a backslash in a module specifier")
    for (const text of ['import { p } from "@/lib/pu\\u0073h"', "import { p } from '@/lib/push\\'", 'import "@/lib/pu\\\nsh"']) {
      expect(newImportProblems(FILE, `${base}${text}\n`, base).join(" | "), text).toContain("backslash in a module specifier")
    }
    // The base file may already hold one: it does not cover a new one.
    const baseWith = `${base}import { q } from "./gantt-utils\\"\n`
    expect(newImportProblems(FILE, `${baseWith}${continued}`, baseWith).join(" | ")).toContain("backslash")
    expect(importSpecifiers('import { a } from "./gantt-utils"\nconst path = "C:\\\\dir"')).not.toContain(BACKSLASH_IN_SPECIFIER)
  })

  it("refuses a hidden import even when the base file already held a comment of that shape", () => {
    const baseWithProse = `${base}// see the file from\n// the start\n`
    expect(importSpecifiers(baseWithProse)).toContain(COMMENT_BEFORE_SPECIFIER)
    const head = `${baseWithProse}import { p } from /* x */ "@/lib/push"\n`
    expect(newImportProblems(FILE, head, baseWithProse).join(" | ")).toContain("has a comment between from or import and the module specifier")
    // The same file, untouched, is refused too: the pattern in a file that is merged is the rule.
    expect(newImportProblems(FILE, baseWithProse, baseWithProse).join(" | ")).toContain("has a comment between")
  })

  it("refuses a comment that pads or hides a specifier, however long, and still reads the plain one", () => {
    const padded = `import { p } from // ${"x".repeat(5000)}\n  "@/lib/push"\n`
    expect(newImportProblems(FILE, `${base}${padded}`, base).join(" | ")).toContain("has a comment between from or import and the module specifier")
    expect(newImportProblems(FILE, `${base}import { w } from "./address-alert"\n`, base)).toEqual([])
  })

  it("is not fooled by a string that holds comment marks: it hides nothing from a check that strips nothing", () => {
    const hidden = 'const open = "/*"\nimport { p } from "@/lib/push"\nconst close = "*/"\n'
    expect(importSpecifiers(hidden)).toEqual(["@/lib/push"])
    expect(newImportProblems(FILE, `${base}${hidden}`, base).join(" | ")).toContain("adds an import of « @/lib/push »")
    const padded = `import {\n${"  a,\n".repeat(3000)}} from "@/lib/push"\n`
    expect(newImportProblems(FILE, `${base}${padded}`, base).join(" | ")).toContain("adds an import of « @/lib/push »")
  })

  it("lets a module import its pure neighbours, and keep the imports it already had", () => {
    expect(newImportProblems(FILE, withNew('import { w } from "./address-alert"', 'import { e } from "@/lib/event-questions"'), base)).toEqual([])
    expect(newImportProblems(FILE, base, base)).toEqual([])
    // « ./staffing » is not in the list but the file imported it before: it is not an addition.
    expect(importSpecifiers(base)).toContain("./staffing")
  })

  it("lets a test import the code it tests, never a path that leaves src/lib", () => {
    const test = "src/lib/__tests__/gantt-utils.test.ts"
    for (const ok of ["../gantt-utils", "@/lib/workload", "./helper"]) expect(newImportProblems(test, `import x from "${ok}"\n`, ""), ok).toEqual([])
    for (const no of ["../../server/x", "../../../etc/x", "@/lib/../app/x", "../sub/x", "/abs/x", "node:child_process"]) expect(newImportProblems(test, `import x from "${no}"\n`, "").join(" | "), no).toContain("adds an import of")
  })

  it("lets a test import what a test needs, not what loads modules or comes from outside", () => {
    const test = "src/lib/__tests__/gantt-utils.test.ts"
    expect(newImportProblems(test, 'import { it } from "vitest"\nimport { fmt } from "../gantt-utils"\nimport { readFileSync } from "node:fs"\n', "")).toEqual([])
    expect(newImportProblems(test, 'import x from "lodash"\n', "").join(" | ")).toContain("adds an import of « lodash »")
    expect(newImportProblems(test, 'import { createRequire } from "node:module"\n', "").join(" | ")).toContain("node:module")
  })

  it("refuses when the content of the file could not be read, or is too large to read", () => {
    expect(newImportProblems(FILE, undefined, base).join(" | ")).toContain("not available")
    expect(newImportProblems(FILE, base, undefined).join(" | ")).toContain("not available")
    expect(newImportProblems(FILE, "x".repeat(200_001), base).join(" | ")).toContain("too large")
  })

  it("is part of the decision: a pull request that adds a sensitive import waits, with the file named", () => {
    const text = `${BASE_TEXT}import { p } from\n  "@/lib/push"\n`
    expect(reasonsOf({ files: [file({ text })] })).toContain("src/lib/gantt-utils.ts adds an import of « @/lib/push »")
  })
})

describe("a diff the gate can read in full", () => {
  it("refuses a diff that shows fewer lines than GitHub counted: what it hides cannot be read", () => {
    expect(reasonsOf({ files: [file({ additions: 40, deletions: 1 })] })).toContain("is incomplete (1+/1- shown, 40+/1- changed)")
  })

  it("refuses a line too long to review", () => {
    expect(reasonsOf({ files: [file({ patch: patch(`  const x = "${"a".repeat(MAX_LINE_LENGTH)}"`) })] })).toContain("too long to review")
  })

  it("refuses a pull request whose file text is missing", () => {
    expect(reasonsOf({ files: [file({ text: undefined })] })).toContain("not available to check its imports")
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

  it("the decision is bound to the commit that was labelled, and a new commit loses the label in a job that never waits in a queue", () => {
    expect(workflow).toContain("REVIEWED_SHA: ${{ github.event.pull_request.head.sha }}")
    expect(workflow).not.toMatch(/^concurrency:/m)
    const [, drop] = workflow.split("  drop-review:")
    const [dropJob] = drop.split("\n  gate:")
    expect(dropJob).toContain("github.event.action == 'synchronize'")
    expect(dropJob).toContain("--remove-label review-ok")
    expect(dropJob).not.toMatch(/concurrency:/)
  })

  it("the maintainer's token reaches the merge step only, never the step that reads the pull request", () => {
    const [, afterDecide] = workflow.split("- name: Decide")
    const [decide, merge] = afterDecide.split("- name: Merge")
    expect(decide).not.toContain("secrets.")
    expect(merge).toContain("secrets.AUTO_MERGE_TOKEN")
    expect(merge).toContain("--match-head-commit")
    expect(merge).not.toMatch(/--admin|--auto/)
  })

  it("no CI job of any workflow that runs npm test or vitest reads a secret other than the job token that pulls the service images", () => {
    const dir = path.join(root, ".github/workflows")
    let found = 0
    for (const name of readdirSync(dir).filter((f) => f.endsWith(".yml"))) {
      const text = readFileSync(path.join(dir, name), "utf8")
      if (!text.includes("\njobs:\n")) continue
      const jobs = text.slice(text.indexOf("\njobs:\n") + 1).split(/\n(?=  [a-z0-9-]+:\n)/).slice(1)
      for (const job of jobs) {
        if (!/npm (?:run )?test|vitest/.test(job)) continue
        found++
        // Every mention of « secrets » must be the job token, whatever else is on the line.
        expect([...job.matchAll(/\bsecrets\b(?!\.GITHUB_TOKEN\b)/g)], `${name}: ${job.split("\n")[0]}`).toEqual([])
        expect(job, `${name}: ${job.split("\n")[0]}`).not.toMatch(/environment:/)
      }
    }
    expect(found).toBeGreaterThanOrEqual(2)
  })

  it("asks for the narrowest permissions", () => {
    expect(workflow).not.toMatch(/issues:\s*(read|write)/)
    expect(workflow).not.toMatch(/contents:\s*write/)
  })
})
