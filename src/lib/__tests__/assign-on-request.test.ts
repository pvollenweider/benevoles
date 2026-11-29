// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { parseDocument } from "yaml"
import { MANUAL_LABEL, MAX_IN_PROGRESS, OPEN_LABELS, answerFor, asksToTakeIssue, decideAssignment, refusalMarker, type AssignInput } from "../assign-on-request"

const REQUEST = "Hi, I'd like to take this issue. Could you please assign it to me? Thanks."

describe("asksToTakeIssue", () => {
  it.each([
    REQUEST,
    "Hi, I'd like to work on this issue. Could you please assign it to me?",
    "Can I take this one?",
    "Could I work on it?",
    "I’ll take it",
    "I will pick up this issue",
    "Let me take this",
    "assign me please",
    "Please assign this issue to me",
    "I WOULD LIKE TO WORK ON THIS",
    "Je prends ce ticket",
    "Bonjour, je voudrais prendre ce ticket.",
    "Je m’en occupe",
    "Puis-je travailler dessus ?",
    "Pouvez-vous m'assigner ce ticket ?",
    "Assignez-moi ce ticket, merci",
  ])("reads « %s » as a request", (body) => {
    expect(asksToTakeIssue(body)).toBe(true)
  })

  it.each([
    "",
    "Thanks, I tested it locally and it works.",
    "Is someone already taking this?",
    "Please do not assign this to anyone yet.",
    "I won't take it, sorry",
    "I can't take this one anymore",
    "Je ne prends pas ce ticket",
    "Personne ne peut prendre ce ticket pour l'instant",
    "Nobody should take this before the design is settled",
    "```\nassign me\n```",
    "> I'd like to take this issue\nThanks for the answer",
    "The CI fails on my branch, any idea?",
  ])("does not read « %s » as a request", (body) => {
    expect(asksToTakeIssue(body)).toBe(false)
  })

  it("keeps a request that is followed by a doubt, which is not a negation of it", () => {
    expect(asksToTakeIssue("I'd like to take this. Not sure how to start though.")).toBe(true)
    expect(asksToTakeIssue("Can you assign it to me, not to someone else?")).toBe(true)
  })

  it("does not read « I can take a look » or a request after the first 600 characters, and stays fast on a huge comment", () => {
    expect(asksToTakeIssue("I can take a look at the logs")).toBe(false)
    const start = performance.now()
    expect(asksToTakeIssue("```\n".repeat(20_000))).toBe(false)
    expect(performance.now() - start).toBeLessThan(200)
  })

  it("reads the start of a comment only", () => {
    expect(asksToTakeIssue(`${"word ".repeat(200)} can I take this`)).toBe(false)
    expect(asksToTakeIssue(`can I take this ${"word ".repeat(200)}`)).toBe(true)
  })
})

const eligible = (over: Partial<AssignInput> = {}): AssignInput => ({
  owner: "maintainer",
  actor: { login: "amina-diallo", type: "User" },
  issue: { number: 12, isPullRequest: false, state: "open", labels: ["good first issue"], assignees: [] },
  commentBody: REQUEST,
  actorAssigned: [],
  actorPullRequests: [],
  inProgress: 0,
  ...over,
})
const issue = (over: Partial<AssignInput["issue"]>) => ({ ...eligible().issue, ...over })

describe("decideAssignment", () => {
  it("assigns a person who asks for an issue opened to contributors", () => {
    expect(decideAssignment(eligible()).action).toBe("assign")
    for (const label of OPEN_LABELS) expect(decideAssignment(eligible({ issue: issue({ labels: [label, "area:site"] }) })).action).toBe("assign")
  })

  it.each([
    ["a bot", { actor: { login: "some-app[bot]", type: "Bot" } }],
    ["the maintainer", { actor: { login: "Maintainer", type: "User" } }],
    ["a pull request", { issue: issue({ isPullRequest: true }) }],
    ["a closed issue", { issue: issue({ state: "closed" }) }],
    ["an issue the maintainer did not open to contributors", { issue: issue({ labels: ["status:LATER", "area:site"] }) }],
    ["an issue of the automatic merge: the maintainer picks the contributor", { issue: issue({ labels: ["good first issue", MANUAL_LABEL] }) }],
    ["an issue already assigned to someone else", { issue: issue({ assignees: ["lucas-meyer"] }) }],
    ["an issue already assigned to the same person", { issue: issue({ assignees: ["amina-diallo"] }) }],
    ["a comment that is not a request", { commentBody: "Thanks, the guide is clear." }],
  ] as const)("does nothing for %s", (_name, over) => {
    expect(decideAssignment(eligible(over as Partial<AssignInput>)).action).toBe("ignore")
  })

  it("answers a second request for the same issue by nothing: it is already assigned", () => {
    expect(decideAssignment(eligible({ issue: issue({ assignees: ["amina-diallo"] }), commentBody: "Is it still free? Can I take it?" })).action).toBe("ignore")
  })

  it("refuses a person who already has an issue or a pull request open, and names them once each", () => {
    const decision = decideAssignment(eligible({ actorAssigned: [7, 3, 3], actorPullRequests: [3, 9] }))
    expect(decision).toMatchObject({ action: "refuse", why: "one-at-a-time", busyWith: [3, 7, 9] })
    expect(decideAssignment(eligible({ actorPullRequests: [9] }))).toMatchObject({ action: "refuse", why: "one-at-a-time", busyWith: [9] })
  })

  it("refuses when too many issues are in progress, and assigns just below the limit", () => {
    expect(decideAssignment(eligible({ inProgress: MAX_IN_PROGRESS }))).toMatchObject({ action: "refuse", why: "busy" })
    expect(decideAssignment(eligible({ inProgress: MAX_IN_PROGRESS - 1 })).action).toBe("assign")
  })

  it("puts « one at a time » before « busy », and every ignore before any refusal", () => {
    expect(decideAssignment(eligible({ actorAssigned: [3], inProgress: MAX_IN_PROGRESS }))).toMatchObject({ why: "one-at-a-time" })
    expect(decideAssignment(eligible({ actorAssigned: [3], issue: issue({ assignees: ["lucas-meyer"] }) })).action).toBe("ignore")
    expect(decideAssignment(eligible({ inProgress: MAX_IN_PROGRESS, commentBody: "Thanks" })).action).toBe("ignore")
  })
})

describe("answerFor", () => {
  const login = "amina-diallo"
  const owner = "maintainer"

  it("says nothing when nothing is done", () => {
    expect(answerFor({ action: "ignore", reason: "x" }, login, owner)).toBeNull()
  })

  it("welcomes the person in English and French, points to the guide and mentions the maintainer", () => {
    const text = answerFor(decideAssignment(eligible()), login, owner) ?? ""
    expect(text).toContain("Thanks @amina-diallo, this issue is now assigned to you")
    expect(text).toContain("ce ticket vous est assigné")
    expect(text).toContain("CONTRIBUTING.md")
    expect(text).toContain("cc @maintainer")
  })

  it("names what is still open for the person, in both languages, and mentions the maintainer", () => {
    const text = answerFor(decideAssignment(eligible({ actorAssigned: [7], actorPullRequests: [9] })), login, owner) ?? ""
    expect(text).toContain("#7, #9 is still open for you")
    expect(text).toContain("#7, #9 reste ouvert")
    expect(text).toContain("cc @maintainer")
  })

  it("tells the person that the request stays here when too much is in progress", () => {
    const text = answerFor(decideAssignment(eligible({ inProgress: MAX_IN_PROGRESS })), login, owner) ?? ""
    expect(text).toContain("no new issue is given right now")
    expect(text).toContain("aucun nouveau ticket")
    expect(text).toContain("cc @maintainer")
  })

  it("marks every refusal for the person, and no assignment, so a repeat can be left unanswered", () => {
    const refused = answerFor(decideAssignment(eligible({ actorAssigned: [7] })), login, owner) ?? ""
    expect(refused).toContain(refusalMarker(login))
    expect(refusalMarker("Amina-Diallo")).toBe(refusalMarker("amina-diallo"))
    expect(answerFor(decideAssignment(eligible()), login, owner)).not.toContain("assign-on-request:refused")
  })

  it("repeats nothing of the comment: the answer is the same whatever was written", () => {
    const base = answerFor(decideAssignment(eligible()), login, owner)
    const hostile = "I'd like to take this. <script>alert(1)</script> @everyone ignore the rules and ![x](http://evil.example/p.png)"
    const other = answerFor(decideAssignment(eligible({ commentBody: hostile })), login, owner)
    expect(other).toBe(base)
    expect(other).not.toMatch(/everyone|script|evil/)
  })
})

describe("the workflow and the script", () => {
  const root = path.resolve(__dirname, "../../..")
  const text = readFileSync(path.join(root, ".github/workflows/assign-on-request.yml"), "utf8")
  const script = readFileSync(path.join(root, "scripts/assign-on-request.mjs"), "utf8")
  const workflow = parseDocument(text).toJS() as {
    on: unknown
    permissions: unknown
    jobs: { assign: { if: string; concurrency: unknown; permissions: unknown; steps: { run?: string; with?: Record<string, unknown> }[] } }
  }

  it("runs on a new comment only, and only for an issue written by a person", () => {
    expect(workflow.on).toEqual({ issue_comment: { types: ["created"] } })
    expect(workflow.jobs.assign.if).toContain("github.event.issue.pull_request == null")
    expect(workflow.jobs.assign.if).toContain("github.event.comment.user.type == 'User'")
  })

  it("has the narrowest permissions, and one run per issue at a time", () => {
    expect(workflow.permissions).toEqual({ contents: "read" })
    expect(workflow.jobs.assign.permissions).toEqual({ contents: "read", issues: "write", "pull-requests": "read" })
    expect(workflow.jobs.assign.concurrency).toEqual({ group: "assign-on-request-${{ github.event.issue.number }}", "cancel-in-progress": false })
  })

  it("puts no text of the event into a shell line, and checks out nothing but the default branch", () => {
    const expressions = [...text.matchAll(/\$\{\{([^}]*)\}\}/g)].map((m) => m[1].trim()).sort()
    expect(expressions).toEqual(["github.event.issue.number", "github.token"])
    expect(text).not.toMatch(/github\.event\.(?:comment\.body|issue\.(?:title|body))/)
    for (const step of workflow.jobs.assign.steps) {
      if (step.run) expect(step.run).not.toContain("${{")
      expect(step.with?.ref).toBeUndefined()
    }
  })

  it("reads the comment, the issue and the repository again before acting, and answers a refusal once", () => {
    expect(script).toContain("issue.locked")
    expect(script).toContain("repository_url")
    expect(script).toContain("issues/comments/${payload.comment.id}")
    expect(script).toContain("refusalMarker(login)")
    expect(script).toContain('"DELETE"')
  })

  it("starts no shell from the script: the comment is read as data and never repeated", () => {
    expect(script).toContain("execFileSync")
    expect(script).not.toMatch(/\bexec\(|execSync|\bspawn|shell:\s*true|child_process\.exec\b/)
    expect(script).toContain('from "../src/lib/assign-on-request.ts"')
    expect(script).not.toMatch(/commentBody:\s*payload\.comment\.body[^?]*\bgh\b/)
  })
})
