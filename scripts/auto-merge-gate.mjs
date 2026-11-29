#!/usr/bin/env node

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Run by .github/workflows/auto-merge.yml when a pull request receives the « review-ok » label.
// Reads facts about the pull request from the GitHub API (never its code), asks
// src/lib/auto-merge-gate.ts whether it may be merged without the maintainer, and merges it or
// says why it waits. `--dry-run` prints the decision without merging or commenting.
//
// Environment: GH_TOKEN (read, and comments), MERGE_TOKEN (the maintainer's token that merges, so
// that the push to main starts the deploy; without it nothing is merged), GITHUB_REPOSITORY,
// PR_NUMBER, LABELED_BY, REVIEWED_SHA (the head commit when the label was set: the decision and the
// merge are about that commit only).
import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"
import { autoMergeDecision } from "../src/lib/auto-merge-gate.ts"

const dryRun = process.argv.includes("--dry-run")
const repo = process.env.GITHUB_REPOSITORY
const number = Number(process.env.PR_NUMBER)
const labeledBy = process.env.LABELED_BY ?? ""
const reviewedSha = process.env.REVIEWED_SHA ?? ""
if (!repo || !Number.isInteger(number) || number <= 0) {
  console.error("GITHUB_REPOSITORY and PR_NUMBER are required")
  process.exit(2)
}
const [owner, name] = repo.split("/")

function gh(args, env = {}) {
  return execFileSync("gh", args, { encoding: "utf8", env: { ...process.env, ...env }, maxBuffer: 32 * 1024 * 1024 })
}
const api = (path) => JSON.parse(gh(["api", path]))
const apiPages = (path) => JSON.parse(gh(["api", "--paginate", "--slurp", path])).flat()

// GitHub computes `mergeable_state` in the background: « unknown » right after an event.
let pull = api(`repos/${repo}/pulls/${number}`)
for (let i = 0; i < 6 && pull.mergeable_state === "unknown"; i++) {
  await new Promise((resolve) => setTimeout(resolve, 5000))
  pull = api(`repos/${repo}/pulls/${number}`)
}
const headSha = pull.head.sha
// Checks are read on the reviewed commit; when the head has moved, the gate refuses below.
const checkedSha = /^[0-9a-f]{40}$/.test(reviewedSha) ? reviewedSha : headSha

const files = apiPages(`repos/${repo}/pulls/${number}/files?per_page=100`).map((f) => ({
  path: f.filename,
  status: f.status,
  additions: f.additions,
  deletions: f.deletions,
  previousPath: f.previous_filename,
}))

// The latest run of each check name on the head commit.
const latest = new Map()
for (const page of apiPages(`repos/${repo}/commits/${checkedSha}/check-runs?per_page=100`)) {
  for (const run of page.check_runs ?? []) {
    const seen = latest.get(run.name)
    if (!seen || new Date(run.started_at) > new Date(seen.started_at)) latest.set(run.name, run)
  }
}
const checks = [...latest.values()].map((run) => ({ name: run.name, conclusion: run.conclusion }))

const query = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) { pullRequest(number: $number) {
    closingIssuesReferences(first: 20) { nodes { number state repository { nameWithOwner } labels(first: 50) { nodes { name } } assignees(first: 20) { nodes { login } } } }
  } } }`
const closing = JSON.parse(gh(["api", "graphql", "-f", `query=${query}`, "-F", `owner=${owner}`, "-F", `name=${name}`, "-F", `number=${number}`]))
const closingIssues = closing.data.repository.pullRequest.closingIssuesReferences.nodes.map((issue) => ({
  repo: issue.repository.nameWithOwner,
  number: issue.number,
  state: issue.state,
  labels: issue.labels.nodes.map((l) => l.name),
  assignees: issue.assignees.nodes.map((a) => a.login),
}))

const decision = autoMergeDecision({
  repoOwner: owner,
  repo,
  labeledBy,
  reviewedSha,
  pr: {
    headSha,
    author: pull.user.login,
    baseRef: pull.base.ref,
    draft: pull.draft,
    mergeableState: pull.mergeable_state,
    labels: pull.labels.map((l) => l.name),
  },
  closingIssues,
  files,
  checks,
})

const summary = decision.merge
  ? `Pull request #${number} (${headSha.slice(0, 7)}) passes the automatic merge gate.`
  : `Pull request #${number} (${headSha.slice(0, 7)}) waits for the maintainer:\n${decision.reasons.map((r) => `- ${r}`).join("\n")}`
console.log(summary)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)

if (dryRun) process.exit(0)

if (!decision.merge) {
  gh(["pr", "comment", String(number), "--repo", repo, "--body", `This pull request is not merged automatically. It waits for the maintainer's review:\n\n${decision.reasons.map((r) => `- ${r}`).join("\n")}`])
  process.exit(0)
}

if (!process.env.MERGE_TOKEN) {
  console.log("MERGE_TOKEN is not set: the gate is open, nothing is merged.")
  process.exit(0)
}
// --match-head-commit: a commit pushed since the decision cancels the merge.
gh(["pr", "merge", String(number), "--repo", repo, "--squash", "--match-head-commit", reviewedSha], { GH_TOKEN: process.env.MERGE_TOKEN })
console.log(`Merged #${number} at ${reviewedSha.slice(0, 7)}.`)
