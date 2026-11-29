#!/usr/bin/env node

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Run by .github/workflows/auto-merge.yml when a pull request receives the « review-ok » label.
// Reads facts about the pull request from the GitHub API (never its code), asks
// src/lib/auto-merge-gate.ts whether it may be merged without the maintainer, and says why not
// when it may not. It never merges and never holds the maintainer's token: when the decision is
// positive it writes `merge=true` to GITHUB_OUTPUT, and a separate step does the merge.
// `--dry-run` prints the decision without commenting or writing the output.
//
// The decision is taken twice, a few seconds apart, on freshly read facts: a label removed or an
// issue changed in between turns it into a refusal.
//
// Environment: GH_TOKEN (read, and comments), GITHUB_REPOSITORY, PR_NUMBER, LABELED_BY,
// REVIEWED_SHA (the head commit when the label was set: the decision is about that commit only).
import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"
import { GITHUB_ACTIONS_APP_ID, autoMergeDecision } from "../src/lib/auto-merge-gate.ts"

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
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function gh(args) {
  return execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
}
const api = (path) => JSON.parse(gh(["api", path]))
const apiPages = (path) => JSON.parse(gh(["api", "--paginate", "--slurp", path])).flat()

/**
 * Reads a commit's git tree level by level: an entry tells a regular file (mode 100644) from a
 * symbolic link (120000), a submodule or an executable, which the files API of a pull request
 * does not.
 */
function treeReader(commitSha) {
  const commit = api(`repos/${repo}/git/commits/${commitSha}`)
  const trees = new Map()
  const tree = (sha) => {
    if (!trees.has(sha)) trees.set(sha, api(`repos/${repo}/git/trees/${sha}`))
    return trees.get(sha)
  }
  return (path) => {
    let level = tree(commit.tree.sha)
    const parts = path.split("/")
    for (let i = 0; i < parts.length; i++) {
      if (level.truncated) return null
      const entry = level.tree.find((e) => e.path === parts[i])
      if (!entry) return null
      if (i === parts.length - 1) return entry
      if (entry.type !== "tree") return null
      level = tree(entry.sha)
    }
    return null
  }
}
function kindOf(entry) {
  if (!entry) return "unknown"
  if (entry.type === "tree") return "dir"
  if (entry.type === "commit") return "submodule"
  if (entry.type === "blob" && entry.mode === "100644") return "file"
  if (entry.type === "blob" && entry.mode === "120000") return "symlink"
  return `file of mode ${entry.mode}`
}
function textOf(entry) {
  if (!entry || entry.type !== "blob" || entry.mode !== "100644") return undefined
  const blob = api(`repos/${repo}/git/blobs/${entry.sha}`)
  return blob.encoding === "base64" ? Buffer.from(blob.content, "base64").toString("utf8") : undefined
}

const query = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) { pullRequest(number: $number) {
    closingIssuesReferences(first: 20) {
      pageInfo { hasNextPage }
      nodes {
        number state repository { nameWithOwner }
        labels(first: 50) { pageInfo { hasNextPage } nodes { name } }
        assignees(first: 20) { pageInfo { hasNextPage } nodes { login } }
      }
    }
  } } }`

/** Reads every fact the rules need and returns the decision about the current head commit. */
async function evaluate() {
  // GitHub computes `mergeable_state` in the background: « unknown » right after an event.
  let pull = api(`repos/${repo}/pulls/${number}`)
  for (let i = 0; i < 6 && pull.mergeable_state === "unknown"; i++) {
    await sleep(5000)
    pull = api(`repos/${repo}/pulls/${number}`)
  }
  const headSha = pull.head.sha

  // The changed files between the base commit and the head commit as they are now. Both are
  // commits, which cannot change: a force-push cannot swap the diff between two reads.
  const baseSha = pull.base.sha
  const compare = JSON.parse(gh(["api", "--paginate", "--slurp", `repos/${repo}/compare/${baseSha}...${headSha}?per_page=100`])).flatMap((page) => page.files ?? [])
  const atHead = treeReader(headSha)
  const atBase = treeReader(baseSha)
  const files = compare.map((f) => {
    const head = f.status === "removed" ? null : atHead(f.filename)
    const kind = f.status === "removed" ? "removed" : kindOf(head)
    return {
      path: f.filename,
      status: f.status,
      additions: f.additions,
      deletions: f.deletions,
      patch: f.patch,
      kind,
      text: kind === "file" ? textOf(head) : undefined,
      baseText: f.status === "added" ? "" : textOf(atBase(f.filename)),
    }
  })

  // The latest run of each check, by name and by app: the checks come from the head commit.
  const latest = new Map()
  for (const page of apiPages(`repos/${repo}/commits/${headSha}/check-runs?per_page=100`)) {
    for (const run of page.check_runs ?? []) {
      const key = `${run.name}\u0000${run.app?.id ?? ""}`
      const seen = latest.get(key)
      if (!seen || new Date(run.started_at) > new Date(seen.started_at)) latest.set(key, run)
    }
  }
  const checks = [...latest.values()].map((run) => ({ name: run.name, conclusion: run.conclusion, appId: run.app?.id ?? null }))

  const closing = JSON.parse(gh(["api", "graphql", "-f", `query=${query}`, "-F", `owner=${owner}`, "-F", `name=${name}`, "-F", `number=${number}`]))
  const refs = closing.data.repository.pullRequest.closingIssuesReferences
  const closingIssues = refs.nodes.map((issue) => ({
    repo: issue.repository.nameWithOwner,
    number: issue.number,
    state: issue.state,
    labels: issue.labels.nodes.map((l) => l.name),
    assignees: issue.assignees.nodes.map((a) => a.login),
    complete: !issue.labels.pageInfo.hasNextPage && !issue.assignees.pageInfo.hasNextPage,
  }))

  // Neither the head nor the base may have moved while the facts were read.
  const after = api(`repos/${repo}/pulls/${number}`)
  if (after.head.sha !== headSha || after.base.sha !== baseSha) return { decision: { merge: false, reasons: ["a commit was pushed while the facts were being read"] }, headSha: after.head.sha }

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
    closingComplete: !refs.pageInfo.hasNextPage,
    files,
    checks,
  })
  return { decision, headSha }
}

let { decision, headSha } = await evaluate()
if (decision.merge) {
  await sleep(4000)
  const again = await evaluate()
  if (!again.decision.merge || again.headSha !== headSha) {
    decision = { merge: false, reasons: ["the facts changed while the decision was being taken", ...again.decision.reasons] }
    headSha = again.headSha
  }
}

// File names and reasons come from the pull request: no mention can be triggered from them.
const reasons = decision.reasons.map((r) => r.replaceAll("@", "@​"))
const summary = decision.merge
  ? `Pull request #${number} (${headSha.slice(0, 7)}) passes the automatic merge gate.`
  : `Pull request #${number} (${headSha.slice(0, 7)}) waits for the maintainer:\n${reasons.map((r) => `- ${r}`).join("\n")}`
console.log(summary)
console.log(`App checked for the required checks: ${GITHUB_ACTIONS_APP_ID} (GitHub Actions).`)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)

if (dryRun) process.exit(0)

if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `merge=${decision.merge}\n`)
if (!decision.merge) {
  gh(["pr", "comment", String(number), "--repo", repo, "--body", `This pull request is not merged automatically. It waits for the maintainer's review:\n\n${reasons.map((r) => `- ${r}`).join("\n")}`])
}
