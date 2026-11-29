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
]

/** Plain ASCII names under src/lib/__tests__: no separator, no look-alike character. */
const TEST_PATH = /^src\/lib\/__tests__\/[A-Za-z0-9][A-Za-z0-9._-]*\.test\.ts$/

/**
 * Added lines of a source module that send the pull request back to the maintainer. The rules
 * name identifiers, not call shapes: `fetch`, `process` or `globalThis` are refused wherever they
 * appear, so a comment between the name and the parenthesis, a line break or an optional chain
 * changes nothing. They are tripwires on text: they refuse the obvious ways to a global, a name
 * built from literals or read by a string key, and they make obfuscation conspicuous. They do not
 * stop a name built from variables, nor a change of logic, a costly regular expression or a slow
 * loop: those stay with the review.
 */
const SOURCE_DENY: [RegExp, string][] = [
  [/\b(?:process|require|module|exports|global|globalThis|window|self|document|navigator|localStorage|sessionStorage|location|history|opener|postMessage|indexedDB|caches|BroadcastChannel|MessageChannel|Notification|Function|eval|Reflect|Proxy|WebAssembly|Worker|importScripts|SharedArrayBuffer|Atomics)\b/, "uses a global object, the environment or a way to run code"],
  [/\b(?:fetch|XMLHttpRequest|WebSocket|WebSocketStream|WebTransport|RTCPeerConnection|RTCDataChannel|EventSource|SharedWorker|sendBeacon|Request|Response|URL|URLSearchParams)\b/, "reaches the network"],
  [/\bchild_process\b|\bexecSync\b|\bexecFile\b|\bspawn(?:Sync)?\b/, "starts a process"],
  [/\bconstructor\b|__proto__|\bprototype\b|\bsetPrototypeOf\b/, "touches constructors or prototypes"],
  [/\bset(?:Timeout|Interval)\s*\(\s*["'`]/, "runs a string as code"],
  [/\bimport\s*\(|\bimport\.meta\b/, "loads a module at run time"],
  // Tripwires: a name built at run time (« "con" + "structor" ») or read by a string key is how a
  // global is reached without writing its name. They make such code conspicuous and refused; they
  // do not make it impossible (a name can also be built from variables).
  [/\[\s*["'`]|["'`]\s*\+\s*["'`]|\.join\s*\(\s*["'`]{2}\s*\)|fromCharCode|fromCodePoint|String\.raw/, "builds a name at run time or reads a property by a string"],
  [/\bthis\b|getPrototypeOf|getOwnProperty(?:Descriptors?|Names)|\bwith\s*\(/, "reaches an object it was not given"],
  [/\\u\{?[0-9a-fA-F]|\\x[0-9a-fA-F]{2}/, "uses an escape sequence"],
  [/https?:\/\/|wss?:\/\//, "writes a URL"],
  [/\batob\b|\bbtoa\b|\bBuffer\b|\bcrypto\b/, "encodes or hashes data"],
  [/\bwhile\s*\(\s*(?:true|1)\s*\)|\bfor\s*\(\s*;\s*;\s*\)/, "starts an endless loop"],
  [/\bfs\b|node:/, "uses the file system or a Node module"],
  [/\\(?:\r?$|[\r\u2028\u2029])/, "has a backslash before a line break, which continues a string on the next line"],
]

/** Added lines of a test that send the pull request back to the maintainer. */
const TEST_DENY: [RegExp, string][] = [
  [/child_process|\bexecSync\b|\bexecFile\b|\bspawn(?:Sync)?\b|node:(?:net|http|https|http2|dns|tls|dgram|worker_threads|vm|cluster|inspector|repl)\b|from\s+["'](?:net|http|https|http2|dns|tls|dgram|worker_threads|vm|cluster)["']/, "starts a process or opens a connection"],
  [/\beval\b|\bFunction\b|\bconstructor\b|__proto__|\bprototype\b|\bimport\s*\(|\bvi\.(?:importActual|importMock|doMock|doUnmock)\b/, "runs a string as code, loads a module at run time or touches prototypes"],
  [/\bglobalThis\b|\bglobal\b|\brequire\b|\bcreateRequire\b|node:module|\bprocess\.(?!env\b)/, "reaches a global object or loads a module"],
  [/\[\s*["'`]|["'`]\s*\+\s*["'`]|fromCharCode|fromCodePoint/, "builds a name at run time or reads a property by a string"],
  [/writeFile|appendFile|rmSync|unlinkSync|mkdirSync|\bcopyFile|\brenameSync/, "writes to the file system"],
  [/\bfetch\b|XMLHttpRequest|WebSocket|\bWorker\b|\bSharedWorker\b|importScripts|WebAssembly|\bAtomics\b|SharedArrayBuffer|\bReflect\b|\bProxy\b/, "reaches the network, starts a worker or loads code"],
  [/https?:\/\/(?!(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net)|example|localhost|benevol\.app)\b)/i, "writes a URL outside example domains"],
  [/\\(?:\r?$|[\r\u2028\u2029])/, "has a backslash before a line break, which continues a string on the next line"],
]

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
  /** The text of the file at the head commit, and at the base commit (empty when the file is added). */
  text?: string
  baseText?: string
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

/** Longest added line the gate reads: a longer one is refused as too long to review. */
export const MAX_LINE_LENGTH = 400
/** Largest file whose imports the gate reads. */
export const MAX_TEXT_LENGTH = 200_000

/**
 * The module an import of a source module reaches, when it is one of AUTO_MERGE_MODULES: a pure
 * module may import its pure neighbours, never a sensitive module of src/lib or anything else.
 */
function importedModule(spec: string): string | null {
  if (spec.startsWith("@/lib/")) return `src/lib/${spec.slice("@/lib/".length)}.ts`
  if (spec.startsWith("./")) return `src/lib/${spec.slice(2)}.ts`
  return null
}

/**
 * What a test of src/lib may import: the test runner, a few Node modules that read, and the code it
 * tests, which is any module of src/lib (a name, no path that leaves src/lib).
 */
function testImportAllowed(spec: string): boolean {
  if (["vitest", "node:fs", "node:path", "node:url", "node:assert"].includes(spec)) return true
  // « ../name » and « ./name »: one segment, so no path that climbs out of src/lib.
  if (/^\.\.?\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(spec)) return true
  return /^@\/lib\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(spec) && !spec.split("/").includes("..")
}

/**
 * What importSpecifiers reports when a comment stands between « from » or « import » and what
 * follows. Real code never writes one; a comment there can only pad or hide a specifier, so it is
 * refused as if it were an import that is not allowed.
 */
export const COMMENT_BEFORE_SPECIFIER = "a comment between from or import and the module specifier"
/**
 * A backslash in a module specifier: a string continues on the next line after one, and its escapes
 * give a name other than the text. « from "@/lib/pu\⏎sh" » is « @/lib/push » to JavaScript and
 * matches no pattern here. Real specifiers hold none.
 */
export const BACKSLASH_IN_SPECIFIER = "a backslash in a module specifier"
/** A dynamic import or import.meta, read over the whole file so that a line break after the keyword hides nothing. */
export const DYNAMIC_IMPORT = "a dynamic import or import.meta"
const MARKERS: readonly string[] = ["a comment between from or import and the module specifier", "a backslash in a module specifier", "a dynamic import or import.meta"]

/**
 * Module specifiers of the import and export-from statements of a whole file: every « from "x" »
 * and « import "x" », whitespace allowed between the keyword and the quote. Nothing is stripped
 * beforehand (removing comments needs to know where strings begin, and a string that holds « /* »
 * would then hide an import), and a comment between the keyword and the quote is not skipped but
 * reported (see COMMENT_BEFORE_SPECIFIER): each pattern reads whitespace and one quote, so the scan
 * is linear. A mention inside a comment or a string counts as an import: the check errs toward
 * refusing.
 */
export function importSpecifiers(text: string): string[] {
  const specs: string[] = []
  // The closing quote is the opening one: an apostrophe inside a double-quoted name is part of it
  // (« "./a'/../push" » is a path that climbs out of a folder named « a' »).
  for (const keyword of ["from", "import"]) {
    for (const m of text.matchAll(new RegExp(String.raw`\b${keyword}\s*(?:"([^"\n]*)"|'([^'\n]*)')`, "g"))) specs.push(m[1] ?? m[2])
  }
  if (/\b(?:from|import)\s*(?:\/\*|\/\/)/.test(text)) specs.push(COMMENT_BEFORE_SPECIFIER)
  if (/\b(?:from|import)\s*(?:"[^"\n]*\\|'[^'\n]*\\)/.test(text)) specs.push(BACKSLASH_IN_SPECIFIER)
  if (/\bimport\s*(?:\(|\.)/.test(text)) specs.push(DYNAMIC_IMPORT)
  return specs
}

/**
 * The imports a pull request adds to a file: those of the head text that the base text did not
 * have. A module keeps the imports it already has (they are part of its listing); a new one must
 * be a module of the list, or, in a test, one of the few a test needs. A comment before a module
 * specifier is refused in any case, even when the base file already had one.
 */
export function newImportProblems(filePath: string, text: string | undefined, baseText: string | undefined): string[] {
  if (text === undefined || baseText === undefined) return [`the content of ${filePath} is not available to check its imports`]
  if (text.length > MAX_TEXT_LENGTH || baseText.length > MAX_TEXT_LENGTH) return [`${filePath} is too large to check its imports`]
  const known = new Set(importSpecifiers(baseText))
  const allowed = TEST_PATH.test(filePath) ? testImportAllowed : (spec: string) => {
    const target = importedModule(spec)
    return target !== null && AUTO_MERGE_MODULES.includes(target)
  }
  // The marker is refused wherever it appears in the file as it would be after the merge, whatever
  // the base held: a comment that already stood before a specifier must not cover a new one.
  return importSpecifiers(text)
    .filter((spec) => MARKERS.includes(spec) || (!known.has(spec) && !allowed(spec)))
    .map((spec) =>
      MARKERS.includes(spec)
        ? `${filePath} has ${spec}, which an automatic merge refuses`
        : `${filePath} adds an import of « ${spec} », which an automatic merge may not add`,
    )
}

/** What the added lines of a diff do that an automatic merge refuses; one entry per finding. */
export function addedLineProblems(filePath: string, patch: string): string[] {
  const deny = TEST_PATH.test(filePath) ? TEST_DENY : SOURCE_DENY
  const problems = new Set<string>()
  // GitHub gives a diff without file headers: every line that starts with « + » is an added line,
  // even when its text starts with « ++ ».
  for (const raw of patch.split("\n")) {
    if (!raw.startsWith("+")) continue
    const line = raw.slice(1)
    if (line.length > MAX_LINE_LENGTH) problems.add(`${filePath} has a line of more than ${MAX_LINE_LENGTH} characters, too long to review`)
    for (const [re, why] of deny) if (re.test(line)) problems.add(`${filePath} ${why}`)
  }
  return [...problems]
}

/**
 * What the added lines of CHANGELOG.md may not hold: raw HTML (the file is rendered on the public
 * site, sanitized afterwards, but this does not rely on it; the marker « <!-- interne --> » is the
 * only tag allowed) and a link with a script scheme.
 */
export function changelogProblems(patch: string): string[] {
  const problems = new Set<string>()
  for (const raw of patch.split("\n")) {
    if (!raw.startsWith("+")) continue
    const line = raw.slice(1).replaceAll("<!-- interne -->", "")
    if (/[<]/.test(line)) problems.add("CHANGELOG.md adds an HTML tag")
    // An inline link « [x](javascript:...) » and a reference definition « [id]: javascript:... ».
    if (/\]\(\s*(?:javascript|data|vbscript):|^\s*\[[^\]]*\]:\s*(?:javascript|data|vbscript):/i.test(line)) problems.add("CHANGELOG.md adds a link with a script scheme")
  }
  return [...problems]
}

/** The added and removed lines a diff shows, to compare with what GitHub says it changed. */
function patchCounts(patch: string): { added: number; removed: number } {
  let added = 0
  let removed = 0
  for (const line of patch.split("\n")) {
    if (line.startsWith("+")) added++
    else if (line.startsWith("-")) removed++
  }
  return { added, removed }
}

const ALLOWED_STATUS = new Set(["added", "modified"])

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
    if (file.patch === undefined) {
      reasons.push(`the diff of ${file.path} is not available (too large or binary)`)
      continue
    }
    // A diff that shows fewer lines than GitHub counted is cut: what it hides cannot be read.
    const { added, removed } = patchCounts(file.patch)
    if (added !== file.additions || removed !== file.deletions) reasons.push(`the diff of ${file.path} is incomplete (${added}+/${removed}- shown, ${file.additions}+/${file.deletions}- changed)`)
    if (file.path === "CHANGELOG.md") {
      reasons.push(...changelogProblems(file.patch))
      continue
    }
    reasons.push(...addedLineProblems(file.path, file.patch))
    reasons.push(...newImportProblems(file.path, file.text, file.baseText))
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
