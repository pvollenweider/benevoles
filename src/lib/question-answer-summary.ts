// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Consolidated answers to an event's custom questions (#686), e.g. how many t-shirts of each size
 * to order. Counting the stored answers would be wrong: an answer is kept once per volunteer and
 * event, also after the volunteer cancels. So the people counted are taken from the
 * registrations:
 * - « confirmés »: at least one confirmed registration (status "active") on the event, once each,
 *   whatever their number of shifts;
 * - « en attente »: no confirmed registration, but at least one on the waitlist, offered a spot or
 *   waiting for the organizer's approval, shown apart as a margin for the order;
 * - cancelled (or refused) only: not counted.
 * Archived questions are left out. A number question (#1015) is summed instead of counted by answer:
 * its total, then how many people answered. A follow-up question (#1016) comes right after its
 * parent and counts only the people it was asked to (their parent answer shows it), « Sans
 * réponse » included. A question asked to some postes only (#1140, a follow-up through its parent)
 * counts only the people with a counting registration on one of them, confirmed or waiting as of
 * those registrations: a volunteer confirmed at the reception but waiting for the bar is waiting
 * for a bar question. Pure, no Prisma: also used by the print sheets.
 */
import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { csvDocument } from "./data-export"
import { NO, YES, followUpApplies, formOrder, parseWholeNumber } from "./event-questions"
import { fmtHour } from "./registrations-list"
import { effectiveScope } from "./question-scope"
import { conditionValues, type QuestionTexts } from "./question-text"

export type SummaryQuestion = {
  id: string
  label: string
  type: string
  options: string[]
  archivedAt?: Date | string | null
  /** Follow-up question (#1016): its parent and the parent's answers that show it. */
  parentId?: string | null
  showIfValues?: string[]
  /** Who is asked (#1140): "roles" counts only the people on displayRoleNames. */
  displayScope?: string | null
  displayRoleNames?: string[] | null
  answers: { volunteerId: string; values: string[] }[]
}
/** A registration that can count; its shift's poste for a question asked to some postes (#1140). */
export type SummaryRegistration = { volunteerId: string; status: string; shift?: { roleName: string } | null }

/**
 * "option": a current choice; "removed": a choice no longer offered; "text": a group of short texts;
 * "total": the sum of a number question's answers; "count": how many people answered it; "none": no answer.
 */
export type SummaryRowKind = "option" | "removed" | "text" | "total" | "count" | "none"
/** `answer` is empty for the lines that count: `rowLabel` names them. */
export type SummaryRow = { answer: string; kind: SummaryRowKind; confirmed: number; waiting: number }
/** A follow-up's condition (#1016), the answers that show it and its parent's label, and how many people it was asked to. */
export type SummaryCondition = { values: string[]; parent: string; confirmed: number; waiting: number }
/** A question asked to some postes only (#1140): the postes, and how many people it was asked to. */
export type SummaryScope = { roles: string[]; confirmed: number; waiting: number }
export type QuestionSummary = { id: string; label: string; type: string; rows: SummaryRow[]; condition?: SummaryCondition; scope?: SummaryScope }
export type AnswerSummary = { confirmedCount: number; waitingCount: number; questions: QuestionSummary[] }

const CONFIRMED_STATUSES = new Set(["active"])
/** Not a place yet, but likely to become one: the margin of an order. */
const WAITING_STATUSES = new Set(["waiting", "offered", "requested"])


/** Trimmed, inner spaces collapsed, without accents nor case: « Végétarien » and « vegetarien » match. */
export function textKey(s: string): string {
  return s.trim().replace(/\s+/g, " ").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr")
}

/**
 * What to read of an event for the summary, as a Prisma `select` (plain object, no Prisma import):
 * the active questions with their answers, and the registrations that can count, on shifts that
 * still take place. Spread into an org-scoped `event.findFirst`.
 */
export const answerSummarySelect = {
  questions: {
    where: { archivedAt: null },
    orderBy: { position: "asc" as const },
    select: { id: true, label: true, type: true, options: true, archivedAt: true, parentId: true, showIfValues: true, displayScope: true, displayRoleNames: true, answers: { select: { volunteerId: true, values: true } } },
  },
  registrations: {
    where: { status: { in: [...CONFIRMED_STATUSES, ...WAITING_STATUSES] }, shift: { status: { not: "cancelled" } } },
    select: { volunteerId: true, status: true, shift: { select: { roleName: true } } },
  },
}

/**
 * The same `select`, the registrations narrowed to some postes (the « Secteur » filter, #1170):
 * `shiftWhere` is ANDed into the registration's shift condition; `{}` gives answerSummarySelect.
 */
export function answerSummarySelectFor(shiftWhere: { roleName?: { in: string[] } }) {
  return {
    ...answerSummarySelect,
    registrations: {
      ...answerSummarySelect.registrations,
      where: { ...answerSummarySelect.registrations.where, shift: { ...answerSummarySelect.registrations.where.shift, ...shiftWhere } },
    },
  }
}

/** Each volunteer once: "confirmed" wins over "waiting"; volunteers with neither are left out. */
export function countedPeople(registrations: SummaryRegistration[]): Map<string, "confirmed" | "waiting"> {
  const people = new Map<string, "confirmed" | "waiting">()
  for (const r of registrations) {
    if (CONFIRMED_STATUSES.has(r.status)) people.set(r.volunteerId, "confirmed")
    else if (WAITING_STATUSES.has(r.status) && !people.has(r.volunteerId)) people.set(r.volunteerId, "waiting")
  }
  return people
}

/** How carefully a spelling is typed: its capitals and accents. */
const care = (s: string) => [...s].filter((c) => c !== textKey(c)).length

/**
 * The spelling shown for a group of short texts: the one most people typed; on a tie, the one with
 * the most capitals and accents (« Végétarien » over « vegetarien »), then alphabetical.
 */
function representative(spellings: Map<string, number>): string {
  return [...spellings.entries()]
    .sort(([a, na], [b, nb]) => nb - na || care(b) - care(a) || a.localeCompare(b, "fr"))[0][0]
}

type Tally = { confirmed: number; waiting: number }
const bump = (t: Tally, who: "confirmed" | "waiting") => { t[who] += 1 }

function summarizeQuestion(q: SummaryQuestion, people: Map<string, "confirmed" | "waiting">): QuestionSummary {
  const answers = new Map(q.answers.map((a) => [a.volunteerId, a.values.map((v) => v.trim()).filter(Boolean)]))
  const none: Tally = { confirmed: 0, waiting: 0 }
  let rows: SummaryRow[]

  if (q.type === "number") {
    const total: Tally = { confirmed: 0, waiting: 0 }
    const count: Tally = { confirmed: 0, waiting: 0 }
    for (const [volunteerId, who] of people) {
      const n = parseWholeNumber(answers.get(volunteerId)?.[0])
      if (n === null || Number.isNaN(n)) { bump(none, who); continue }
      total[who] += n
      bump(count, who)
    }
    rows = [
      { answer: "", kind: "total", ...total },
      { answer: "", kind: "count", ...count },
    ]
  } else if (q.type === "text") {
    const groups = new Map<string, Tally & { spellings: Map<string, number> }>()
    for (const [volunteerId, who] of people) {
      const value = answers.get(volunteerId)?.[0]
      if (!value) { bump(none, who); continue }
      const key = textKey(value)
      let g = groups.get(key)
      if (!g) { g = { confirmed: 0, waiting: 0, spellings: new Map() }; groups.set(key, g) }
      bump(g, who)
      const spelling = value.replace(/\s+/g, " ")
      g.spellings.set(spelling, (g.spellings.get(spelling) ?? 0) + 1)
    }
    // Independent of the order the database returns: ties are broken on the text itself.
    rows = [...groups.values()]
      .map((g) => ({ answer: representative(g.spellings), kind: "text" as const, confirmed: g.confirmed, waiting: g.waiting }))
      .sort((a, b) => b.confirmed - a.confirmed || b.waiting - a.waiting || a.answer.localeCompare(b.answer, "fr"))
  } else {
    const current = q.type === "yesno" ? [YES, NO] : q.options
    const tallies = new Map<string, Tally>(current.map((o) => [o, { confirmed: 0, waiting: 0 }]))
    const removed: string[] = []
    for (const [volunteerId, who] of people) {
      const values = answers.get(volunteerId) ?? []
      if (values.length === 0) { bump(none, who); continue }
      // A multiple choice counts each chosen option: the totals can exceed the number of people.
      for (const v of new Set(values)) {
        let t = tallies.get(v)
        if (!t) { t = { confirmed: 0, waiting: 0 }; tallies.set(v, t); removed.push(v) }
        bump(t, who)
      }
    }
    rows = [
      ...current.map((o) => ({ answer: o, kind: "option" as const, ...tallies.get(o)! })),
      // Options removed after somebody chose them: still counted, after the current ones.
      ...removed.sort((a, b) => a.localeCompare(b, "fr")).map((o) => ({ answer: o, kind: "removed" as const, ...tallies.get(o)! })),
    ]
  }
  rows.push({ answer: "", kind: "none", ...none })
  return { id: q.id, label: q.label, type: q.type, rows }
}

/**
 * The people a follow-up (#1016) was asked to: those whose answer to the parent shows it. Nobody
 * when the parent is not among the active questions.
 */
function concerned(q: SummaryQuestion, parent: SummaryQuestion | undefined, people: Map<string, "confirmed" | "waiting">): Map<string, "confirmed" | "waiting"> {
  if (!parent) return new Map()
  const answers = new Map(parent.answers.map((a) => [a.volunteerId, a.values]))
  return new Map([...people].filter(([volunteerId]) => followUpApplies(q, answers.get(volunteerId))))
}

const tally = (people: Map<string, "confirmed" | "waiting">) => {
  const whos = [...people.values()]
  return { confirmed: whos.filter((w) => w === "confirmed").length, waiting: whos.filter((w) => w === "waiting").length }
}

export function answerSummary(questions: SummaryQuestion[], registrations: SummaryRegistration[]): AnswerSummary {
  const people = countedPeople(registrations)
  const counts = [...people.values()]
  const active = formOrder(questions.filter((q) => !q.archivedAt))
  const byId = new Map(active.map((q) => [q.id, q]))
  // The people a question is asked to (#1140): everyone counted, or those on its postes, classified
  // by their registrations on these postes only.
  const askedTo = (roles: string[] | null) => {
    if (roles === null) return people
    const set = new Set(roles)
    return countedPeople(registrations.filter((r) => r.shift && set.has(r.shift.roleName)))
  }
  return {
    confirmedCount: counts.filter((w) => w === "confirmed").length,
    waitingCount: counts.filter((w) => w === "waiting").length,
    questions: active.map((q) => {
      const roles = effectiveScope(q, byId)
      const scoped = askedTo(roles)
      if (!q.parentId) {
        const summary = summarizeQuestion(q, scoped)
        return roles === null ? summary : { ...summary, scope: { roles, ...tally(scoped) } }
      }
      const parent = byId.get(q.parentId)
      const asked = concerned(q, parent, scoped)
      const whos = [...asked.values()]
      return {
        ...summarizeQuestion(q, asked),
        condition: {
          values: q.showIfValues ?? [],
          parent: parent?.label ?? "",
          confirmed: whos.filter((w) => w === "confirmed").length,
          waiting: whos.filter((w) => w === "waiting").length,
        },
      }
    }),
  }
}

/**
 * Under a follow-up (#1016): whom it was asked to. « Posée seulement si « Oui » à « … » :
 * 3 bénévoles confirmés concernés », with the waiting people when the summary has them.
 */
export function conditionLine(t: QuestionTexts, c: SummaryCondition, waiting: boolean): string {
  const said = { values: conditionValues(t, c.values), label: c.parent, count: c.confirmed }
  return waiting ? t("condition.askedWaiting", { ...said, waiting: String(c.waiting) }) : t("condition.asked", said)
}

/**
 * Under a question asked to some postes only (#1140): whom it was asked to. « Posée seulement pour
 * Bar, Cuisine. 3 bénévoles confirmés concernés. », with the waiting people when the summary has them.
 */
export function scopeLine(t: QuestionTexts, s: SummaryScope, waiting: boolean): string {
  if (s.roles.length === 0) return t("scope.askedNobody")
  const said = { roles: s.roles.join(", "), count: s.confirmed }
  return waiting ? t("scope.askedWaiting", { ...said, waiting: String(s.waiting) }) : t("scope.asked", said)
}

/** An answer as shown and exported: a removed choice says so. */
export function rowLabel(t: QuestionTexts, row: SummaryRow): string {
  switch (row.kind) {
    case "total": return t("summary.total")
    case "count": return t("summary.count")
    case "none": return t("summary.noAnswer")
    case "removed": return t("summary.removedChoice", { answer: row.answer })
    default: return row.answer
  }
}

/** « 12 bénévoles confirmés » / « 1 bénévole confirmé ». */
export function confirmedLine(t: QuestionTexts, n: number): string {
  return t("summary.people", { count: n })
}

/** « 3 en attente (liste d'attente ou demande à valider) », empty when nobody. */
export function waitingLine(t: QuestionTexts, n: number): string {
  return n > 0 ? t("summary.waitingPeople", { count: String(n) }) : ""
}

/**
 * « État au 5 octobre 2026 à 14h32 », in the organization's time zone (hours written like the rest of the app, fmtHour): registrations keep moving
 * until the order.
 */
export function stateAt(t: QuestionTexts, d: Date, timeZone: string): string {
  const time = dateText(d, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
  return t("summary.stamp", { date: dateText(d, currentLocale(), { timeZone, day: "numeric", month: "long", year: "numeric" }), time: fmtHour(time) })
}


/** Under a number question: what its total is, and that the waiting people have their own (#1015). */
export function numberNote(t: QuestionTexts, waiting: boolean): string {
  return t(waiting ? "summary.numberWaiting" : "summary.number")
}

/** The summary as CSV, one line per answer, to send to a supplier as is. */
export function answerSummaryCsv(t: QuestionTexts, summary: AnswerSummary): string {
  // A follow-up (#1016) says its condition next to its label: the file is read on its own.
  // A question asked to some postes (#1140) names them the same way.
  const label = (q: QuestionSummary) => {
    if (q.condition) return t("condition.csv", { question: q.label, values: conditionValues(t, q.condition.values), label: q.condition.parent })
    if (!q.scope) return q.label
    return q.scope.roles.length === 0 ? t("scope.csvNobody", { question: q.label }) : t("scope.csv", { question: q.label, roles: q.scope.roles.join(", ") })
  }
  return csvDocument(
    [t("summary.question"), t("summary.answer"), t("summary.confirmed"), t("summary.waiting")],
    summary.questions.flatMap((q) => q.rows.map((r) => [label(q), rowLabel(t, r), r.confirmed, r.waiting])),
  )
}
