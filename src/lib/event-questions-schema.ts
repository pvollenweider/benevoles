// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The admin API's schema of a custom question (#483). Apart from event-questions.ts so that zod
 * stays out of the public sign-up page's JavaScript (#773).
 */
import { serverTexts } from "@/i18n/answers"
import { z } from "zod"
import { NUMBER_ANSWER_MAX, QUESTION_TYPES } from "./event-questions"
import { DISPLAY_SCOPES, normalisedScope } from "./question-scope"

const say = serverTexts("eventAnswers")

/** Options without case-insensitive duplicates, the first spelling kept. */
function firstSpellings(options: string[]): string[] {
  const seen = new Set<string>()
  return options.filter((o) => {
    const k = o.toLocaleLowerCase("fr")
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

export const questionSchema = z
  .object({
    label: z.string().trim().min(1, { error: () => say("questions.label") }).max(120),
    type: z.enum(QUESTION_TYPES),
    options: z.array(z.string().trim().min(1).max(60)).max(12).default([]),
    required: z.boolean().default(false),
    /** Bounds of a number question (#1015), whole numbers 0 or more; ignored for the other types. */
    minValue: z.number({ error: () => say("questions.bounds.min.whole") }).int({ error: () => say("questions.bounds.min.whole") }).min(0, { error: () => say("questions.bounds.min.negative") }).max(NUMBER_ANSWER_MAX, { error: () => say("questions.bounds.min.tooBig", { max: String(NUMBER_ANSWER_MAX) }) }).nullable().optional(),
    maxValue: z.number({ error: () => say("questions.bounds.max.whole") }).int({ error: () => say("questions.bounds.max.whole") }).min(0, { error: () => say("questions.bounds.max.negative") }).max(NUMBER_ANSWER_MAX, { error: () => say("questions.bounds.max.tooBig", { max: String(NUMBER_ANSWER_MAX) }) }).nullable().optional(),
    /** Poste the question concerns (#984, part 3); "" or null for none, absent to keep it on an edit. */
    roleName: z.string().trim().max(100).nullable().optional(),
    /** Parent question of a follow-up (#1016); "" or null for none, absent to keep it on an edit. */
    parentId: z.string().trim().max(40).nullable().optional(),
    /** The parent's answers that show the follow-up; checked against the parent by the route. */
    showIfValues: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
    /** Who is asked (#1140): the whole event, or some postes; absent to keep it on an edit. */
    displayScope: z.enum(DISPLAY_SCOPES).optional(),
    /** The postes of a "roles" scope; checked against the event's postes by the route. */
    displayRoleNames: z.array(z.string().trim().min(1).max(100)).max(100).optional(),
  })
  .transform((q) => ({
    ...q,
    options: q.type === "single" || q.type === "multiple" ? firstSpellings(q.options) : [],
    // The minimum is stored, 0 when left out; a maximum left out means none.
    minValue: q.type === "number" ? (q.minValue ?? 0) : null,
    maxValue: q.type === "number" ? (q.maxValue ?? null) : null,
    ...(q.roleName !== undefined ? { roleName: q.roleName || null } : {}),
    // Without a parent, no accepted values; absent, both kept as they are on an edit.
    ...(q.parentId !== undefined ? { parentId: q.parentId || null, showIfValues: q.parentId ? [...new Set(q.showIfValues ?? [])] : [] } : { showIfValues: undefined }),
    // The scope as stored (whole event: no names), or absent to keep it on an edit.
    ...(q.displayScope !== undefined ? normalisedScope({ displayScope: q.displayScope, displayRoleNames: q.displayRoleNames }) : { displayScope: undefined, displayRoleNames: undefined }),
  }))
  .refine((q) => !(q.type === "single" || q.type === "multiple") || q.options.length >= 2, { error: () => say("questions.twoChoices"), path: ["options"] })
  .refine((q) => q.maxValue === null || q.minValue === null || q.minValue <= q.maxValue, { error: () => say("questions.order"), path: ["maxValue"] })
export type QuestionInput = z.infer<typeof questionSchema>
