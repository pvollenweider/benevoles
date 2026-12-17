// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * A sign-up question proposed by an MCP assistant (#1742, lot 5c), read as the question editor
 * reads it. Apart from mcp-change-proposals.ts (node:crypto) so the review page's client component
 * can use it (src/lib/__tests__/client-node-imports.test.ts).
 */
import { questionSchema, type QuestionInput } from "@/lib/event-questions-schema"
import type { ProposalOperation } from "@/lib/mcp-change-proposals"

export type QuestionOperation = Extract<ProposalOperation, { op: "create_question" }>

/** A parent created in the same proposal is named `ref:<key>` until it exists. */
export const questionRefId = (key: string) => `ref:${key}`

/**
 * The question as the editor would store it (src/lib/event-questions-schema.ts: trimmed, options
 * deduplicated, bounds of a number), its parent named by id or by `ref:<key>`; or the first problem.
 */
export function parsedQuestion(o: QuestionOperation): { ok: true; question: QuestionInput } | { ok: false; message: string } {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- not question fields
  const { op, ref: _ref, parentRef, ...fields } = o
  const parsed = questionSchema.safeParse({ ...fields, ...(parentRef ? { parentId: questionRefId(parentRef) } : {}) })
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Question invalide." }
  return { ok: true, question: parsed.data }
}
