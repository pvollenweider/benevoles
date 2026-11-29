// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { MAX_CHANGED_LINES, MAX_FILES, REQUIRED_CHECKS, autoMergeDecision, isAllowedPath, type GateInput } from "../auto-merge-gate"

const SHA = "a".repeat(40)
const green = REQUIRED_CHECKS.map((name) => ({ name, conclusion: "success" }))

/** A pull request that may be merged: every test below breaks exactly one rule of it. */
function eligible(over: Partial<GateInput> = {}): GateInput {
  return {
    repoOwner: "maintainer",
    repo: "maintainer/app",
    labeledBy: "maintainer",
    reviewedSha: SHA,
    pr: { headSha: SHA, author: "amina-diallo", baseRef: "main", draft: false, mergeableState: "clean", labels: ["review-ok"] },
    closingIssues: [{ repo: "maintainer/app", number: 12, state: "OPEN", labels: ["good first issue", "auto-merge"], assignees: ["amina-diallo"] }],
    files: [
      { path: "src/lib/gantt-utils.ts", status: "modified", additions: 2, deletions: 2 },
      { path: "src/lib/__tests__/gantt-utils.test.ts", status: "modified", additions: 8, deletions: 0 },
      { path: "CHANGELOG.md", status: "modified", additions: 1, deletions: 0 },
    ],
    checks: [...green, { name: "Lighthouse", conclusion: "success" }],
    ...over,
  }
}

const reasonsOf = (over: Partial<GateInput>) => autoMergeDecision(eligible(over)).reasons.join(" | ")

describe("autoMergeDecision", () => {
  it("merges a small reviewed change to shared logic, its test and the changelog", () => {
    expect(autoMergeDecision(eligible())).toEqual({ merge: true, reasons: [] })
  })

  it("waits when the review label was set by anyone but the maintainer's account", () => {
    expect(reasonsOf({ labeledBy: "amina-diallo" })).toContain("not by the maintainer's account")
  })

  it("waits when a commit was pushed after the review: the label of the old head does not carry over", () => {
    const base = eligible()
    expect(reasonsOf({ pr: { ...base.pr, headSha: "b".repeat(40) } })).toContain("pushed after the review")
  })

  it("waits when the reviewed commit is unknown", () => {
    expect(reasonsOf({ reviewedSha: "" })).toContain("reviewed commit is unknown")
    expect(reasonsOf({ reviewedSha: "main" })).toContain("reviewed commit is unknown")
  })

  it("waits when the review label is gone (a new commit removes it)", () => {
    const base = eligible()
    expect(reasonsOf({ pr: { ...base.pr, labels: [] } })).toContain("does not carry « review-ok »")
  })

  it("waits on a draft, on another base branch, and on the maintainer's own pull request", () => {
    const base = eligible()
    expect(reasonsOf({ pr: { ...base.pr, draft: true } })).toContain("is a draft")
    expect(reasonsOf({ pr: { ...base.pr, baseRef: "release" } })).toContain("not main")
    expect(reasonsOf({ pr: { ...base.pr, author: "maintainer" } })).toContain("maintainer's own pull requests")
  })

  it.each(["behind", "dirty", "blocked", "unknown", "draft"])("waits when GitHub reports « %s »", (mergeableState) => {
    const base = eligible()
    expect(autoMergeDecision(eligible({ pr: { ...base.pr, mergeableState } })).merge).toBe(false)
  })

  it("accepts « unstable »: this gate's own run is a check still in progress", () => {
    const base = eligible()
    expect(autoMergeDecision(eligible({ pr: { ...base.pr, mergeableState: "unstable" }, checks: [...green, { name: "Gate", conclusion: null }] })).merge).toBe(true)
  })

  it("waits when the pull request closes no issue", () => {
    expect(reasonsOf({ closingIssues: [] })).toContain("closes no issue")
  })

  it("waits when the closed issue belongs to another repository, where anyone sets labels and assignees", () => {
    const closingIssues = [{ repo: "amina-diallo/sandbox", number: 1, state: "OPEN", labels: ["auto-merge"], assignees: ["amina-diallo"] }]
    const decision = autoMergeDecision(eligible({ closingIssues }))
    expect(decision.merge).toBe(false)
    expect(decision.reasons.join(" | ")).toContain("amina-diallo/sandbox#1, an issue of another repository")
  })

  it("waits when the issue lacks the maintainer's « auto-merge » label", () => {
    expect(reasonsOf({ closingIssues: [{ repo: "maintainer/app", number: 12, state: "OPEN", labels: ["good first issue"], assignees: ["amina-diallo"] }] })).toContain("#12 does not carry « auto-merge »")
  })

  it("waits when the issue is assigned to someone else, or already closed", () => {
    expect(reasonsOf({ closingIssues: [{ repo: "maintainer/app", number: 12, state: "OPEN", labels: ["auto-merge"], assignees: ["lucas-meyer"] }] })).toContain("not assigned to amina-diallo")
    expect(reasonsOf({ closingIssues: [{ repo: "maintainer/app", number: 12, state: "CLOSED", labels: ["auto-merge"], assignees: ["amina-diallo"] }] })).toContain("#12 is not open")
  })

  it("waits when one of several closed issues is not labelled: a labelled issue cannot carry another", () => {
    const closingIssues = [
      { repo: "maintainer/app", number: 12, state: "OPEN", labels: ["auto-merge"], assignees: ["amina-diallo"] },
      { repo: "maintainer/app", number: 13, state: "OPEN", labels: [], assignees: ["amina-diallo"] },
    ]
    expect(reasonsOf({ closingIssues })).toContain("#13 does not carry")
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
    "src/lib/notifications/outbox.ts",
    "content/guide/GUIDE_ADMIN.md",
    "src/lib/__tests__/fixture.json",
  ])("waits when the pull request touches %s", (file) => {
    const base = eligible()
    const decision = autoMergeDecision(eligible({ files: [...base.files, { path: file, status: "modified", additions: 1, deletions: 0 }] }))
    expect(decision.merge).toBe(false)
    expect(decision.reasons.join(" | ")).toContain(`${file} is outside`)
  })

  it.each([
    "src/lib/auth-guard.ts",
    "src/lib/token-vault.ts",
    "src/lib/prisma-org.ts",
    "src/lib/env.ts",
    "src/lib/second-factor-guard.ts",
    "src/lib/security-headers.ts",
    "src/lib/rate-limit.ts",
    "src/lib/push-endpoint.ts",
    "src/lib/request-origin.ts",
    "src/lib/auto-merge-gate.ts",
    "src/lib/__tests__/auto-merge-gate.test.ts",
    "src/lib/audit-exceptions.ts",
    "src/lib/admin-bootstrap.ts",
    "src/lib/invitation-sending.ts",
    "src/lib/member-erasure-register.ts",
    "src/lib/workload-guard.ts",
    "src/lib/apex-redirect.ts",
    "src/lib/shifts-admin.ts",
  ])("keeps %s with the maintainer, even under src/lib", (file) => {
    expect(isAllowedPath(file)).toBe(false)
  })

  it.each(["src/lib/gantt-utils.ts", "src/lib/event-questions.ts", "src/lib/__tests__/urls.test.ts", "src/components/__tests__/DayTimeline.react.test.tsx", "CHANGELOG.md"])("lets %s through", (file) => {
    expect(isAllowedPath(file)).toBe(true)
  })

  it("checks where a renamed file came from: a sensitive file cannot be moved out of sight", () => {
    const files = [{ path: "src/lib/helpers.ts", previousPath: "src/lib/auth-guard.ts", status: "renamed", additions: 0, deletions: 0 }]
    expect(reasonsOf({ files })).toContain("src/lib/auth-guard.ts is outside")
  })

  it("waits above the size limits", () => {
    expect(reasonsOf({ files: [{ path: "src/lib/gantt-utils.ts", status: "modified", additions: MAX_CHANGED_LINES, deletions: 1 }] })).toContain("lines changed")
    const many = Array.from({ length: MAX_FILES + 1 }, (_, i) => ({ path: `src/lib/module-${i}.ts`, status: "modified", additions: 1, deletions: 0 }))
    expect(reasonsOf({ files: many })).toContain("files changed")
    expect(reasonsOf({ files: [] })).toContain("changes no file")
  })

  it("waits when a required check is missing, pending or failed", () => {
    expect(reasonsOf({ checks: green.slice(1) })).toContain("« Draft content » did not run")
    expect(reasonsOf({ checks: [{ name: "Draft content", conclusion: null }, ...green.slice(1)] })).toContain("« Draft content » is « pending »")
    expect(reasonsOf({ checks: [{ name: "Draft content", conclusion: "failure" }, ...green.slice(1)] })).toContain("« Draft content » is « failure »")
  })

  it("waits when a check that is not required failed, or waits for an approval", () => {
    expect(reasonsOf({ checks: [...green, { name: "Lighthouse", conclusion: "failure" }] })).toContain("« Lighthouse » is « failure »")
    expect(reasonsOf({ checks: [...green, { name: "CodeQL", conclusion: "action_required" }] })).toContain("« CodeQL » is « action_required »")
  })

  it("lists every reason at once, so the maintainer reads them in one pass", () => {
    const base = eligible()
    const decision = autoMergeDecision(eligible({ pr: { ...base.pr, draft: true }, closingIssues: [], checks: [] }))
    expect(decision.reasons.length).toBeGreaterThanOrEqual(2 + REQUIRED_CHECKS.length)
  })
})

describe("the gate and the repository agree", () => {
  const root = path.resolve(__dirname, "../../..")

  it("requires the checks that ci.yml names", () => {
    const ci = readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8")
    for (const name of REQUIRED_CHECKS) {
      const plain = name.replace(/, \d\/\d\)$/, "")
      expect(ci, name).toContain(plain)
    }
  })

  it("the workflow never checks out or runs the code of the pull request", () => {
    const workflow = readFileSync(path.join(root, ".github/workflows/auto-merge.yml"), "utf8")
    expect(workflow).toContain("pull_request_target")
    expect(workflow).not.toMatch(/ref:\s*\$\{\{\s*github\.event\.pull_request\.head/)
    expect(workflow).not.toMatch(/github\.head_ref|pull_request\.head\.ref|pull_request\.title|pull_request\.body/)
    expect(workflow).not.toMatch(/npm (ci|install|run|test)/)
    // The decision is bound to the commit that was labelled, and a new commit loses the label at once.
    expect(workflow).toContain("REVIEWED_SHA: ${{ github.event.pull_request.head.sha }}")
    expect(workflow).not.toMatch(/^concurrency:/m)
  })
})
