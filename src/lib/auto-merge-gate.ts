// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The safety valve of automatic merges (scripts/auto-merge-gate.mjs, .github/workflows/auto-merge.yml).
 *
 * A pull request from a contributor is merged without the maintainer only when every rule below
 * holds. The rules are fixed code, not judgement: the code review that sets the `review-ok` label
 * reads text written by a stranger and can be fooled, so nothing here depends on it.
 *
 * - WHERE: only the modules named in AUTO_MERGE_MODULES (an explicit list, never a deny-list of
 *   names: a sensitive file can carry an innocuous name), tests of src/lib, and the changelog.
 * - WHAT: the added lines are matched against fixed patterns (environment, network, processes,
 *   code from strings, new imports). The content is never interpreted as instructions.
 * - WHO: the issue was chosen by the maintainer (label, assignee, this repository), and the label
 *   `review-ok` was set by the maintainer's account on the very commit that is merged.
 * - PROOF: the required checks come from GitHub Actions on that commit.
 */

/** Set by the maintainer on an issue: its pull request may be merged without them. */
export const ISSUE_LABEL = "auto-merge"
/** Set on a pull request once its head commit was reviewed: code correct, what the issue asks. */
export const REVIEW_LABEL = "review-ok"
/** Added and removed lines, all files together. */
export const MAX_CHANGED_LINES = 200
export const MAX_FILES = 15
/** The GitHub Actions app, the one the ruleset of `main` requires its checks from. */
export const GITHUB_ACTIONS_APP_ID = 15368

/** The checks the ruleset of `main` requires, by name. */
export const REQUIRED_CHECKS = [
  "Draft content",
  "Type-check, lint & tests",
  "Build (Next.js)",
  "E2E (Playwright, 1/2)",
  "E2E (Playwright, 2/2)",
] as const

/**
 * The source modules an automatic merge may change, by exact path. A module goes here only when it
 * is pure logic: no database, no session, no secret, no network, no tenant scoping. The list is
 * part of this file, which an automatic merge can never change: only the maintainer extends it.
 */
export const AUTO_MERGE_MODULES: readonly string[] = [
  "src/lib/address-alert.ts",
  "src/lib/event-questions.ts",
  "src/lib/gantt-utils.ts",
  "src/lib/shifts-admin.ts",
  "src/lib/workload.ts",
]

/** Plain ASCII names under src/lib/__tests__: no separator, no look-alike character. */
const TEST_PATH = /^src\/lib\/__tests__\/[A-Za-z0-9][A-Za-z0-9._-]*\.test\.ts$/

/**
 * Added lines of a source module that send the pull request back to the maintainer. The rules
 * name identifiers, not call shapes: `fetch`, `process` or `globalThis` are refused wherever they
 * appear, so a comment between the name and the parenthesis, a line break or an optional chain
 * changes nothing. Strings built at run time cannot reach a global once every way to a global is
 * refused (`globalThis`, `window`, `self`, `global`, `Function`, `constructor`, `eval`, imports).
 * They are fixed patterns on text, not a proof that code is harmless: a change of logic, a costly
 * regular expression or a slow loop stays with the review.
 */
const SOURCE_DENY: [RegExp, string][] = [
  [/\b(?:process|require|module|exports|global|globalThis|window|self|document|navigator|localStorage|sessionStorage|Function|eval|Reflect|Proxy|WebAssembly|Worker|importScripts|SharedArrayBuffer|Atomics)\b/, "uses a global object, the environment or a way to run code"],
  [/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|Request|Response|URL|URLSearchParams)\b/, "reaches the network"],
  [/\bchild_process\b|\bexecSync\b|\bexecFile\b|\bspawn(?:Sync)?\b/, "starts a process"],
  [/\bconstructor\b|__proto__|\bprototype\b|\bsetPrototypeOf\b/, "touches constructors or prototypes"],
  [/\bset(?:Timeout|Interval)\s*\(\s*["'`]/, "runs a string as code"],
  [/\bimport\s*\(|\bimport\.meta\b/, "loads a module at run time"],
  [/\\u\{?[0-9a-fA-F]|\\x[0-9a-fA-F]{2}/, "uses an escape sequence"],
  [/https?:\/\/|wss?:\/\//, "writes a URL"],
  [/\batob\b|\bbtoa\b|\bBuffer\b|\bcrypto\b/, "encodes or hashes data"],
  [/\bwhile\s*\(\s*(?:true|1)\s*\)|\bfor\s*\(\s*;\s*;\s*\)/, "starts an endless loop"],
  [/\bfs\b|node:/, "uses the file system or a Node module"],
]

/** Added lines of a test that send the pull request back to the maintainer. */
const TEST_DENY: [RegExp, string][] = [
  [/child_process|\bexecSync\b|\bexecFile\b|\bspawn(?:Sync)?\b|node:(?:net|http|https|http2|dns|tls|dgram|worker_threads|vm|cluster|inspector|repl)\b|from\s+["'](?:net|http|https|http2|dns|tls|dgram|worker_threads|vm|cluster)["']/, "starts a process or opens a connection"],
  [/\beval\b|\bFunction\b|\bconstructor\b|__proto__|\bprototype\b|\bimport\s*\(/, "runs a string as code or touches prototypes"],
  [/writeFile|appendFile|rmSync|unlinkSync|mkdirSync|\bcopyFile|\brenameSync/, "writes to the file system"],
  [/\bfetch\b|XMLHttpRequest|WebSocket/, "reaches the network"],
  [/https?:\/\/(?!(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net)|example|localhost|benevol\.app)\b)/i, "writes a URL outside example domains"],
]

const IMPORT_FROM = /(?:\bfrom|^\s*import)\s+["']([^"']+)["']/

export type ChangedFile = {
  path: string
  /** GitHub's file status: added, modified, changed, renamed, copied, removed. */
  status: string
  additions: number
  deletions: number
  /** The unified diff of the file; absent when GitHub does not give it (too large, binary). */
  patch?: string
  /** What the path is at the head commit: « file », « symlink », « submodule », « dir ». */
  kind: string
}

export type GateInput = {
  repoOwner: string
  /** « owner/name » of the repository the pull request targets. */
  repo: string
  /** Who set `review-ok`: only the maintainer's account may. */
  labeledBy: string
  /** The head commit when « review-ok » was set: the only commit this decision is about. */
  reviewedSha: string
  pr: {
    /** The head commit now. */
    headSha: string
    author: string
    baseRef: string
    draft: boolean
    /**
     * GitHub's `mergeable_state`. « clean »: up to date, no conflict, required checks passed.
     * « unstable »: the same, with a check that is not required still running or failed: this gate's
     * own run is one, so it is accepted here and every check is read below.
     */
    mergeableState: string
    labels: string[]
  }
  /** The issues the pull request closes (`Closes #N`). */
  closingIssues: { repo: string; number: number; state: string; labels: string[]; assignees: string[]; complete: boolean }[]
  /** False when GitHub has more closing issues than were read. */
  closingComplete: boolean
  files: ChangedFile[]
  /** Check runs of the head commit, the latest run of each name and app. */
  checks: { name: string; conclusion: string | null; appId: number | null }[]
}

export type GateDecision = { merge: boolean; reasons: string[] }

export function isAllowedPath(path: string): boolean {
  return path === "CHANGELOG.md" || AUTO_MERGE_MODULES.includes(path) || TEST_PATH.test(path)
}

/**
 * The module an import of a source module reaches, when it is one of AUTO_MERGE_MODULES: a pure
 * module may import its pure neighbours, never a sensitive module of src/lib or anything else.
 */
function importedModule(spec: string): string | null {
  if (spec.startsWith("@/lib/")) return `src/lib/${spec.slice("@/lib/".length)}.ts`
  if (spec.startsWith("./")) return `src/lib/${spec.slice(2)}.ts`
  return null
}

/** What the added lines of a diff do that an automatic merge refuses; one entry per finding. */
export function addedLineProblems(filePath: string, patch: string): string[] {
  const isTest = TEST_PATH.test(filePath)
  const deny = isTest ? TEST_DENY : SOURCE_DENY
  const problems = new Set<string>()
  // GitHub gives a diff without file headers: every line that starts with « + » is an added line,
  // even when its text starts with « ++ ».
  for (const raw of patch.split("\n")) {
    if (!raw.startsWith("+")) continue
    const line = raw.slice(1)
    for (const [re, why] of deny) if (re.test(line)) problems.add(`${filePath} ${why}`)
    if (!isTest) {
      const spec = IMPORT_FROM.exec(line)?.[1]
      if (spec !== undefined) {
        const target = importedModule(spec)
        if (target === null || !AUTO_MERGE_MODULES.includes(target)) problems.add(`${filePath} adds an import of « ${spec} », which is not a module of the automatic merge list`)
      }
    }
  }
  return [...problems]
}

const ALLOWED_STATUS = new Set(["added", "modified", "changed"])

/** Every reason the pull request must wait for the maintainer; none means it may be merged. */
export function autoMergeDecision(input: GateInput): GateDecision {
  const reasons: string[] = []
  const { pr } = input

  if (input.labeledBy !== input.repoOwner) reasons.push(`« ${REVIEW_LABEL} » was set by ${input.labeledBy}, not by the maintainer's account`)
  if (!/^[0-9a-f]{40}$/.test(input.reviewedSha)) reasons.push("the reviewed commit is unknown")
  else if (pr.headSha !== input.reviewedSha) reasons.push(`a commit was pushed after the review: ${pr.headSha.slice(0, 7)} is not the reviewed ${input.reviewedSha.slice(0, 7)}`)
  if (!pr.labels.includes(REVIEW_LABEL)) reasons.push(`the pull request does not carry « ${REVIEW_LABEL} »`)
  if (pr.author === input.repoOwner) reasons.push("the maintainer's own pull requests are not merged by this gate")
  if (pr.baseRef !== "main") reasons.push(`the base branch is ${pr.baseRef}, not main`)
  if (pr.draft) reasons.push("the pull request is a draft")
  if (pr.mergeableState !== "clean" && pr.mergeableState !== "unstable") reasons.push(`GitHub reports the pull request as « ${pr.mergeableState} », not « clean »`)

  if (input.closingIssues.length === 0) reasons.push("the pull request closes no issue (« Closes #N »)")
  if (!input.closingComplete) reasons.push("the pull request closes more issues than could be read")
  for (const issue of input.closingIssues) {
    // « Closes owner/other#1 » links an issue of any repository, one whose labels and assignees
    // its owner sets freely: only an issue of this repository counts.
    if (issue.repo !== input.repo) {
      reasons.push(`the pull request closes ${issue.repo}#${issue.number}, an issue of another repository`)
      continue
    }
    if (!issue.complete) reasons.push(`the labels or assignees of issue #${issue.number} were not all read`)
    if (issue.state !== "OPEN") reasons.push(`issue #${issue.number} is not open`)
    if (!issue.labels.includes(ISSUE_LABEL)) reasons.push(`issue #${issue.number} does not carry « ${ISSUE_LABEL} »`)
    if (!issue.assignees.includes(pr.author)) reasons.push(`issue #${issue.number} is not assigned to ${pr.author}`)
  }

  if (input.files.length === 0) reasons.push("the pull request changes no file")
  if (input.files.length > MAX_FILES) reasons.push(`${input.files.length} files changed, ${MAX_FILES} at most`)
  for (const file of input.files) {
    if (!isAllowedPath(file.path)) {
      reasons.push(`${file.path} is outside what an automatic merge may change`)
      continue
    }
    if (!ALLOWED_STATUS.has(file.status)) reasons.push(`${file.path} is ${file.status}: only added or modified files are merged automatically`)
    if (file.kind !== "file") reasons.push(`${file.path} is a ${file.kind} at the head commit, not a regular file`)
    if (file.path === "CHANGELOG.md") continue
    if (file.patch === undefined) reasons.push(`the diff of ${file.path} is not available (too large or binary)`)
    else reasons.push(...addedLineProblems(file.path, file.patch))
  }
  const lines = input.files.reduce((n, f) => n + f.additions + f.deletions, 0)
  if (lines > MAX_CHANGED_LINES) reasons.push(`${lines} lines changed, ${MAX_CHANGED_LINES} at most`)

  for (const name of REQUIRED_CHECKS) {
    const runs = input.checks.filter((c) => c.name === name)
    const foreign = runs.filter((c) => c.appId !== GITHUB_ACTIONS_APP_ID)
    const ours = runs.filter((c) => c.appId === GITHUB_ACTIONS_APP_ID)
    if (foreign.length > 0) reasons.push(`check « ${name} » was also reported by another app (${foreign.map((c) => c.appId ?? "unknown").join(", ")})`)
    if (ours.length === 0) reasons.push(`check « ${name} » did not run on the head commit (GitHub Actions)`)
    for (const run of ours) if (run.conclusion !== "success") reasons.push(`check « ${name} » is « ${run.conclusion ?? "pending"} »`)
  }
  for (const check of input.checks) {
    if (check.conclusion === "failure" || check.conclusion === "timed_out" || check.conclusion === "action_required") {
      if (!REQUIRED_CHECKS.includes(check.name as (typeof REQUIRED_CHECKS)[number])) reasons.push(`check « ${check.name} » is « ${check.conclusion} »`)
    }
  }

  return { merge: reasons.length === 0, reasons }
}
