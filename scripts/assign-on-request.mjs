#!/usr/bin/env node

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Run by .github/workflows/assign-on-request.yml when someone comments on an issue. Reads the
// facts it needs from the GitHub API, asks src/lib/assign-on-request.ts what to do, and either
// assigns the commenter and says so, says why not, or does nothing. The text of the comment is
// read to tell a request from another comment and is never repeated or passed to a shell.
//
// `--dry-run` prints the decision and the answer without assigning or commenting.
// `--event=<file>` reads an event payload from a file instead of GITHUB_EVENT_PATH (to try it).
//
// Environment: GH_TOKEN (issues write), GITHUB_REPOSITORY, GITHUB_EVENT_PATH.
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { answerFor, decideAssignment, refusalMarker } from "../src/lib/assign-on-request.ts"

const dryRun = process.argv.includes("--dry-run")
const eventArg = process.argv.find((a) => a.startsWith("--event="))
const repo = process.env.GITHUB_REPOSITORY
const eventPath = eventArg ? eventArg.slice("--event=".length) : process.env.GITHUB_EVENT_PATH
if (!repo || !eventPath) {
  console.error("GITHUB_REPOSITORY and GITHUB_EVENT_PATH are required")
  process.exit(2)
}
const owner = repo.split("/")[0]

function gh(args) {
  return execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
}
const api = (path) => JSON.parse(gh(["api", path]))
const apiPages = (path) => JSON.parse(gh(["api", "--paginate", "--slurp", path])).flat()

const payload = JSON.parse(readFileSync(eventPath, "utf8"))
if (payload.action !== "created" || !payload.comment || !payload.issue) {
  console.log("Not a new comment on an issue: nothing to do.")
  process.exit(0)
}
const number = payload.issue.number
const login = payload.comment.user.login

// The issue and the comment as they are now, not as the event saw them: a comment can be edited
// or deleted, an issue labelled, assigned, locked or moved before the run starts.
const issue = api(`repos/${repo}/issues/${number}`)
if (!String(issue.repository_url ?? "").endsWith(`/repos/${repo}`)) {
  console.log("The issue is not in this repository any more: nothing to do.")
  process.exit(0)
}
if (issue.locked) {
  console.log("The issue is locked: nothing to do.")
  process.exit(0)
}
let commentBody
try {
  const current = api(`repos/${repo}/issues/comments/${payload.comment.id}`)
  if (current.user.login.toLowerCase() !== login.toLowerCase()) throw new Error("author changed")
  commentBody = current.body ?? ""
} catch {
  console.log("The comment is gone: nothing to do.")
  process.exit(0)
}
const facts = {
  owner,
  actor: { login, type: payload.comment.user.type },
  issue: {
    number,
    isPullRequest: Boolean(issue.pull_request),
    state: issue.state,
    labels: issue.labels.map((l) => (typeof l === "string" ? l : l.name)),
    assignees: issue.assignees.map((a) => a.login),
  },
  commentBody,
  actorAssigned: [],
  actorPullRequests: [],
  inProgress: 0,
}
// The rules that ignore need no counts: stop before listing anything for a comment that is not a request.
if (decideAssignment(facts).action === "ignore") {
  console.log(`#${number} @${login}: ignore (${decideAssignment(facts).reason})`)
  process.exit(0)
}
const here = (n) => n !== number
const listAssigned = () =>
  apiPages(`repos/${repo}/issues?state=open&assignee=${encodeURIComponent(login)}&per_page=100`)
    .map((i) => i.number)
    .filter(here)
facts.actorAssigned = listAssigned()
facts.actorPullRequests = apiPages(`repos/${repo}/pulls?state=open&per_page=100`)
  .filter((p) => p.user.login.toLowerCase() === login.toLowerCase())
  .map((p) => p.number)
  .filter(here)
facts.inProgress = apiPages(`repos/${repo}/issues?state=open&assignee=*&per_page=100`).filter(
  (i) => !i.pull_request && i.assignees.some((a) => a.login.toLowerCase() !== owner.toLowerCase()),
).length

const decision = decideAssignment(facts)
const answer = answerFor(decision, login, owner)
console.log(`#${number} @${login}: ${decision.action} (${decision.reason})`)
if (dryRun) {
  if (answer) console.log(`\n${answer}`)
  process.exit(0)
}
if (decision.action === "ignore") process.exit(0)

if (decision.action === "refuse") {
  // One refusal per person and issue: a repeated request does not notify the maintainer again.
  const mark = refusalMarker(login)
  const seen = apiPages(`repos/${repo}/issues/${number}/comments?per_page=100`).some((c) => c.user.type === "Bot" && (c.body ?? "").includes(mark))
  if (seen) {
    console.log("Already answered: staying silent.")
    process.exit(0)
  }
}

if (decision.action === "assign") {
  gh(["api", "-X", "POST", `repos/${repo}/issues/${number}/assignees`, "-f", `assignees[]=${login}`])
  // Runs for one issue are queued by the workflow: two requests cannot both win.
  const after = api(`repos/${repo}/issues/${number}`).assignees.map((a) => a.login)
  if (after.length !== 1 || after[0].toLowerCase() !== login.toLowerCase()) {
    console.error(`Assignment did not give @${login} the issue alone: ${after.join(", ") || "nobody"}.`)
    process.exit(1)
  }
  // Two issues asked for at the same moment each pass the rules: the runs of different issues are
  // not queued together. The one that sees the other undoes its own and says nothing more.
  const others = listAssigned()
  if (others.length > 0 && others.some((n) => n < number)) {
    gh(["api", "-X", "DELETE", `repos/${repo}/issues/${number}/assignees`, "-f", `assignees[]=${login}`])
    console.log(`@${login} got #${others[0]} at the same time: assignment of #${number} withdrawn.`)
    process.exit(0)
  }
}
gh(["api", "-X", "POST", `repos/${repo}/issues/${number}/comments`, "-f", `body=${answer}`])
