// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The organiser's side of follow-up questions (#1016): which questions can be a parent, why a
 * condition can't be saved, what an edit of a parent may not break, how removing a parent carries
 * its follow-ups, and the order that keeps each follow-up right after its parent. The volunteer's
 * side (which question is asked, what is checked and cleared) is in event-questions.ts. Pure and
 * client-safe (no Prisma, no zod): the editor shows the same rules the admin API enforces.
 */
import { canBeParent, formOrder, parentChoices } from "./event-questions"
import { conditionSentence, type QuestionRefusal, type QuestionTexts } from "./question-text"

// Why a condition is refused: the code of a sentence of the view `questions` (group `refused`).
export const PARENT_UNKNOWN = "parentUnknown"
export const PARENT_SELF = "parentSelf"
export const PARENT_NESTED = "parentNested"
export const PARENT_TYPE = "parentType"
export const HAS_FOLLOW_UPS = "hasFollowUps"
export const VALUES_EMPTY = "valuesEmpty"
export const VALUES_UNKNOWN = "valuesUnknown"
export const PARENT_LOCKED = "parentLocked"
export const VALUES_LOCKED = "valuesLocked"

type Candidate = { id: string; label: string; type: string; options: string[]; parentId?: string | null }

/**
 * The questions the editor offers as parent of `selfId` (null for a new question): the event's
 * active yes/no and choice questions that aren't follow-ups, never the question itself. Empty
 * when the question already has follow-ups (one level only).
 */
export function parentCandidates(questions: Candidate[], selfId: string | null): Candidate[] {
  if (selfId && questions.some((q) => q.parentId === selfId)) return []
  return questions.filter((q) => q.id !== selfId && canBeParent(q))
}

/**
 * The accepted values as stored: the parent's choices that were ticked, in the parent's order,
 * each once. Unknown values are dropped here; `followUpProblem` refuses them first.
 */
export function normalisedShowIf(parent: { type: string; options: string[] }, values: string[]): string[] {
  return parentChoices(parent).filter((c) => values.includes(c))
}

/**
 * Why a question's condition can't be saved, or null. `questions`: the event's active questions,
 * read for this event only (a parent of another event or organisation is « unknown »). `existing`:
 * the question as stored, for an edit. Once answered, a follow-up keeps its parent (it can still be
 * asked to everyone) and its accepted values can only grow: the answers given keep their meaning.
 */
export function followUpProblem(
  input: { selfId: string | null; parentId: string | null; showIfValues: string[] },
  questions: Candidate[],
  existing?: { parentId: string | null; showIfValues: string[]; answerCount: number },
): QuestionRefusal | null {
  const { selfId, parentId, showIfValues } = input
  const answered = (existing?.answerCount ?? 0) > 0
  if (!parentId) return null
  if (answered && parentId !== existing?.parentId) return PARENT_LOCKED
  if (parentId === selfId) return PARENT_SELF
  const parent = questions.find((q) => q.id === parentId)
  if (!parent) return PARENT_UNKNOWN
  if (parent.parentId) return PARENT_NESTED
  if (!canBeParent(parent)) return PARENT_TYPE
  if (selfId && questions.some((q) => q.parentId === selfId)) return HAS_FOLLOW_UPS
  if (showIfValues.length === 0) return VALUES_EMPTY
  const choices = parentChoices(parent)
  if (showIfValues.some((v) => !choices.includes(v))) return VALUES_UNKNOWN
  if (answered && existing!.showIfValues.some((v) => !showIfValues.includes(v))) return VALUES_LOCKED
  return null
}

/**
 * Why an edit of a parent can't be saved because of its follow-ups (#1016), or null: it must stay
 * a yes/no or choice question, and keep every choice a follow-up's condition uses.
 */
export function parentEditProblem(after: { type: string; options: string[] }, followUps: { label: string; showIfValues: string[] }[]): string | null {
  if (followUps.length === 0) return null
  if (!canBeParent(after)) return `La question de suivi « ${followUps[0].label} » dépend de cette question : elle doit rester une question Oui / non ou à choix.`
  const choices = parentChoices(after)
  for (const f of followUps) {
    const missing = f.showIfValues.filter((v) => !choices.includes(v))
    if (missing.length > 0) return `La question de suivi « ${f.label} » s'affiche pour ${missing.map((v) => `« ${v} »`).join(", ")} : ${missing.length > 1 ? "ces choix ne peuvent" : "ce choix ne peut"} pas être retiré${missing.length > 1 ? "s" : ""}.`
  }
  return null
}

/**
 * The positions after a change of the list: the order given, each follow-up moved right after its
 * parent. Returns the ids in their new order.
 */
export function normalisedOrder(questions: { id: string; parentId?: string | null }[]): string[] {
  return formOrder(questions).map((q) => q.id)
}

/**
 * The editor's reorder (#1016): a question without a parent moves with its follow-ups, over the
 * whole previous or next block; a follow-up moves only among its parent's follow-ups. Null when the
 * move is not possible (first or last of its group).
 */
export function moveInGroups<T extends { id: string; parentId?: string | null }>(questions: T[], id: string, delta: -1 | 1): T[] | null {
  const ordered = formOrder(questions)
  const q = ordered.find((x) => x.id === id)
  if (!q) return null
  if (q.parentId) {
    const siblings = ordered.filter((x) => x.parentId === q.parentId)
    const i = siblings.indexOf(q)
    const j = i + delta
    if (j < 0 || j >= siblings.length) return null
    const next = [...siblings]
    ;[next[i], next[j]] = [next[j], next[i]]
    let k = 0
    return ordered.map((x) => (x.parentId === q.parentId ? next[k++] : x))
  }
  const blocks: T[][] = []
  for (const x of ordered) {
    if (x.parentId && blocks.length > 0 && blocks[blocks.length - 1][0].id === x.parentId) blocks[blocks.length - 1].push(x)
    else blocks.push([x])
  }
  const i = blocks.findIndex((b) => b[0].id === id)
  const j = i + delta
  if (j < 0 || j >= blocks.length) return null
  ;[blocks[i], blocks[j]] = [blocks[j], blocks[i]]
  return blocks.flat()
}

/** Whether a question can move up (-1) or down (1) in the editor. */
export function canMove(questions: { id: string; parentId?: string | null }[], id: string, delta: -1 | 1): boolean {
  return moveInGroups(questions, id, delta) !== null
}

/** The condition of a follow-up in the list of questions: « Si « Oui » à « Tu manges… ? » ». */
export function followUpText(t: QuestionTexts, q: { parentId?: string | null; showIfValues?: string[] }, questions: { id: string; label: string }[]): string | null {
  if (!q.parentId) return null
  const parent = questions.find((p) => p.id === q.parentId)
  return parent ? conditionSentence(t, q.showIfValues ?? [], parent.label) : null
}

/**
 * A follow-up's condition in a duplicated event (#378): the copy's id of the parent, from the map
 * of source id to copied id; none when the parent is not copied.
 */
export function duplicatedParent(parentId: string | null | undefined, copiedIds: Map<string, string>): string | null {
  return parentId ? (copiedIds.get(parentId) ?? null) : null
}

/**
 * The editor's field a follow-up refusal is about, to mark and focus it: the parent select, or
 * the accepted answers. Null for any other message.
 */
export function followUpErrorField(code: string): "parent" | "showif" | null {
  if (([VALUES_EMPTY, VALUES_UNKNOWN, VALUES_LOCKED] as string[]).includes(code)) return "showif"
  if (([PARENT_UNKNOWN, PARENT_SELF, PARENT_NESTED, PARENT_TYPE, HAS_FOLLOW_UPS, PARENT_LOCKED] as string[]).includes(code)) return "parent"
  return null
}

/**
 * The lines of the removal confirmation (#483), with what happens to the follow-ups (#1016): they
 * go too, their answers kept in the exports like the question's own.
 */
export function removalLines(t: QuestionTexts, q: { answers: number }, followUps: { label: string; answers: number }[]): string[] {
  return [
    q.answers > 0 ? t("removal.answered", { count: q.answers }) : t("removal.unanswered"),
    ...followUps.map((f) => (f.answers > 0 ? t("removal.followUpAnswered", { label: f.label, count: f.answers }) : t("removal.followUp", { label: f.label }))),
  ]
}

/** The status line after a move: the question, with its follow-ups when they moved with it. */
export function moveStatus(t: QuestionTexts, label: string, followUps: number, position: number, total: number): string {
  return t("moved", { label, count: followUps, position: String(position), total: String(total) })
}
