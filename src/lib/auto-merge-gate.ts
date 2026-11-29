// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The safety valve of automatic merges (scripts/auto-merge-gate.mjs, .github/workflows/auto-merge.yml).
 *
 * A pull request from a contributor is merged without the maintainer only when every rule below
 * holds. The rules are mechanical on purpose: the code review that sets the `review-ok` label reads
 * text written by a stranger, so it can be fooled; this function reads only facts given by GitHub
 * (labels, authors, file paths, sizes, check results) and never the content of the pull request.
 * Whatever the review says, a pull request outside these bounds waits for the maintainer.
 */

/** Set by the maintainer on an issue: its pull request may be merged without them. */
export const ISSUE_LABEL = "auto-merge"
/** Set on a pull request once its head commit was reviewed: code correct, what the issue asks. */
export const REVIEW_LABEL = "review-ok"
/** Added and removed lines, all files together. */
export const MAX_CHANGED_LINES = 200
export const MAX_FILES = 15

/** The checks the ruleset of `main` requires, by name. */
export const REQUIRED_CHECKS = [
  "Draft content",
  "Type-check, lint & tests",
  "Build (Next.js)",
  "E2E (Playwright, 1/2)",
  "E2E (Playwright, 2/2)",
] as const

/** Where an automatic merge may write: shared logic, tests, and the changelog. */
const ALLOWED = [/^src\/lib\/[^/]+\.tsx?$/, /^src\/(?:.+\/)?__tests__\/[^/]+\.(?:test|react\.test)\.tsx?$/, /^CHANGELOG\.md$/]

/**
 * Names that stay with the maintainer even under src/lib: access, secrets, tenant isolation, the
 * environment, outgoing requests and this gate itself.
 */
const SENSITIVE =
  /auth|token|session|password|secret|crypt|prisma|permission|second-factor|totp|security|rate-limit|env\b|sentry|push-endpoint|csrf|origin|auto-merge|audit-exceptions|login|sign-?in|invit|activation|bootstrap|sql|redirect|export|access|admin|guard|vault|erasure|lock/i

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
  closingIssues: { repo: string; number: number; state: string; labels: string[]; assignees: string[] }[]
  files: { path: string; status: string; additions: number; deletions: number; previousPath?: string }[]
  /** Check runs of the head commit, the latest run of each name. */
  checks: { name: string; conclusion: string | null }[]
}

export type GateDecision = { merge: boolean; reasons: string[] }

export function isAllowedPath(path: string): boolean {
  return ALLOWED.some((re) => re.test(path)) && !SENSITIVE.test(path)
}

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
  for (const issue of input.closingIssues) {
    // « Closes owner/other#1 » links an issue of any repository, one whose labels and assignees
    // its owner sets freely: only an issue of this repository counts.
    if (issue.repo !== input.repo) {
      reasons.push(`the pull request closes ${issue.repo}#${issue.number}, an issue of another repository`)
      continue
    }
    if (issue.state !== "OPEN") reasons.push(`issue #${issue.number} is not open`)
    if (!issue.labels.includes(ISSUE_LABEL)) reasons.push(`issue #${issue.number} does not carry « ${ISSUE_LABEL} »`)
    if (!issue.assignees.includes(pr.author)) reasons.push(`issue #${issue.number} is not assigned to ${pr.author}`)
  }

  if (input.files.length === 0) reasons.push("the pull request changes no file")
  if (input.files.length > MAX_FILES) reasons.push(`${input.files.length} files changed, ${MAX_FILES} at most`)
  for (const file of input.files) {
    const paths = file.previousPath ? [file.path, file.previousPath] : [file.path]
    for (const p of paths) if (!isAllowedPath(p)) reasons.push(`${p} is outside what an automatic merge may change`)
  }
  const lines = input.files.reduce((n, f) => n + f.additions + f.deletions, 0)
  if (lines > MAX_CHANGED_LINES) reasons.push(`${lines} lines changed, ${MAX_CHANGED_LINES} at most`)

  for (const name of REQUIRED_CHECKS) {
    const check = input.checks.find((c) => c.name === name)
    if (!check) reasons.push(`check « ${name} » did not run on the head commit`)
    else if (check.conclusion !== "success") reasons.push(`check « ${name} » is « ${check.conclusion ?? "pending"} »`)
  }
  for (const check of input.checks) {
    if (check.conclusion === "failure" || check.conclusion === "timed_out" || check.conclusion === "action_required") {
      if (!REQUIRED_CHECKS.includes(check.name as (typeof REQUIRED_CHECKS)[number])) reasons.push(`check « ${check.name} » is « ${check.conclusion} »`)
    }
  }

  return { merge: reasons.length === 0, reasons }
}
