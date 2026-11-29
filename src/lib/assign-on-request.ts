// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Self-assignment of an issue on request (scripts/assign-on-request.mjs,
 * .github/workflows/assign-on-request.yml).
 *
 * A contributor who comments that they want an issue is assigned to it when every rule below holds,
 * so that two people never work on the same thing and nobody waits for the maintainer to be online.
 * The rules read facts given by GitHub (labels, assignees, counts); the text of the comment is read
 * only to tell a request from any other comment, and is never repeated in an answer.
 *
 * The maintainer still chooses on two points: which issues are open to this (the labels he sets),
 * and who takes an issue labelled `auto-merge`, which stays manual, because the automatic merge
 * gate assumes he picked the contributor.
 */

/** Issues the maintainer prepared for contributors: only these are given on request. */
export const OPEN_LABELS = ["good first issue", "help wanted"] as const
/** The label of the automatic merge gate: its issues are given by the maintainer, never on request. */
export const MANUAL_LABEL = "auto-merge"
/** Issues assigned to people other than the maintainer at the same time: beyond this, a request waits. */
export const MAX_IN_PROGRESS = 5
/** Only the start of a comment is read. */
const MAX_READ = 600

export type AssignInput = {
  /** The maintainer's account. */
  owner: string
  actor: { login: string; type: string }
  issue: { number: number; isPullRequest: boolean; state: string; labels: string[]; assignees: string[] }
  /** The comment, read to tell a request from another comment: never repeated. */
  commentBody: string
  /** Open issues and pull requests already assigned to the actor, other than this issue. */
  actorAssigned: number[]
  /** Open pull requests the actor wrote. */
  actorPullRequests: number[]
  /** Open issues assigned to someone other than the maintainer. */
  inProgress: number
}

export type AssignDecision =
  | { action: "ignore"; reason: string }
  | { action: "assign"; reason: string }
  | { action: "refuse"; reason: string; why: "one-at-a-time" | "busy"; busyWith: number[] }

// Both kinds of apostrophe, before the patterns read the text.
const normalize = (s: string) => s.replace(/[’‘]/g, "'").toLowerCase()

const REQUESTS: RegExp[] = [
  /\b(?:i'd like to|i would like to|i want to|i'll|i will|can i|could i|may i|let me|i'm going to) (?:take|work on|pick up|tackle|handle|do)\b/,
  /\bassign (?:it |this |this issue |the issue |that )?(?:to )?me\b|\bassign me\b/,
  /\bje (?:prends|voudrais prendre|souhaite prendre|veux prendre|peux prendre|m'en occupe|voudrais m'en occuper|travaille sur|voudrais travailler|souhaite travailler)\b/,
  /\bpuis-je (?:prendre|travailler)\b|\bassigne(?:z)?(?:-| )moi\b|\bm'assigner\b/,
]
/** « please do not assign this to anyone »: a negation shortly before the verb is not a request. */
const NEGATION = /\b(?:not|never|don't|do not|no one|nobody|ne|pas|jamais|personne)\b[^.!?\n]{0,30}\b(?:assign|take|prend|assigne|work on)/

/** Whether a comment asks to take the issue: first-person phrasing, English or French, no negation. */
export function asksToTakeIssue(body: string): boolean {
  // Cut first: nothing past the start is read, so a huge comment costs nothing.
  const text = normalize(
    body
      .slice(0, MAX_READ)
      .replace(/```[\s\S]*?```/g, " ")
      .split("\n")
      .filter((line) => !line.trimStart().startsWith(">"))
      .join("\n"),
  )
  if (NEGATION.test(text)) return false
  return REQUESTS.some((re) => re.test(text))
}

export function decideAssignment(input: AssignInput): AssignDecision {
  const { actor, issue } = input
  if (actor.type !== "User") return { action: "ignore", reason: "the comment is not from a person" }
  if (actor.login.toLowerCase() === input.owner.toLowerCase()) return { action: "ignore", reason: "the comment is the maintainer's" }
  if (issue.isPullRequest) return { action: "ignore", reason: "a pull request, not an issue" }
  if (issue.state !== "open") return { action: "ignore", reason: "the issue is not open" }
  if (!OPEN_LABELS.some((label) => issue.labels.includes(label))) return { action: "ignore", reason: "the issue is not one the maintainer opened to contributors" }
  if (issue.labels.includes(MANUAL_LABEL)) return { action: "ignore", reason: "the maintainer picks the contributor of an issue of the automatic merge" }
  if (issue.assignees.length > 0) return { action: "ignore", reason: "the issue is already assigned" }
  if (!asksToTakeIssue(input.commentBody)) return { action: "ignore", reason: "the comment does not ask to take the issue" }
  const busyWith = [...new Set([...input.actorAssigned, ...input.actorPullRequests])].sort((a, b) => a - b)
  if (busyWith.length > 0) return { action: "refuse", reason: "the person already has an issue or a pull request open", why: "one-at-a-time", busyWith }
  if (input.inProgress >= MAX_IN_PROGRESS) return { action: "refuse", reason: `${input.inProgress} issues are already in progress`, why: "busy", busyWith: [] }
  return { action: "assign", reason: "every rule holds" }
}

/** Hidden mark of a refusal, so that the same person is not answered twice on one issue. */
export const refusalMarker = (login: string) => `<!-- assign-on-request:refused:${login.toLowerCase()} -->`

const GUIDE = "https://github.com/pvollenweider/benevoles/blob/main/CONTRIBUTING.md"

/**
 * The answer, fixed text with a login and numbers only: nothing the commenter wrote is repeated.
 * The maintainer is mentioned so that every assignment or refusal reaches him.
 */
export function answerFor(decision: AssignDecision, login: string, owner: string): string | null {
  if (decision.action === "ignore") return null
  if (decision.action === "assign") {
    return [
      `Thanks @${login}, this issue is now assigned to you. Fork the repository, work on a branch of your fork and open one pull request towards \`main\`: the steps are in [CONTRIBUTING.md](${GUIDE}).`,
      "",
      `Merci @${login}, ce ticket vous est assigné. Faites un fork, travaillez sur une branche de votre fork et ouvrez une seule pull request vers \`main\` : les étapes sont dans [CONTRIBUTING.md](${GUIDE}).`,
      "",
      `cc @${owner}`,
    ].join("\n")
  }
  const mark = refusalMarker(login)
  if (decision.why === "one-at-a-time") {
    const open = decision.busyWith.map((n) => `#${n}`).join(", ")
    return [
      `Thanks @${login}. The rule here is one issue and one pull request at a time, and ${open} is still open for you. Come back to this issue once it is merged or closed.`,
      "",
      `Merci @${login}. La règle est un ticket et une pull request à la fois, et ${open} reste ouvert pour vous. Revenez sur ce ticket quand il sera fusionné ou fermé.`,
      "",
      `cc @${owner}`,
      mark,
    ].join("\n")
  }
  return [
    `Thanks @${login}. Several contributions are in progress and they are reviewed one by one, so no new issue is given right now. Your request stays here and the maintainer will answer it.`,
    "",
    `Merci @${login}. Plusieurs contributions sont en cours et elles sont relues une par une : aucun nouveau ticket n'est donné pour l'instant. Votre demande reste ici et le mainteneur y répondra.`,
    "",
    `cc @${owner}`,
    mark,
  ].join("\n")
}
