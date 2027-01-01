// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { serverTexts } from "@/i18n/answers"

const say = serverTexts("messageAnswers")

/**
 * Sending or scheduling a message opened from an assistant's draft (#1742, lot 4) consumes the
 * draft in the same transaction as the history row and the outbox (or the scheduled row): the
 * draft is deleted, so a second send of it (double click, replay) finds nothing and the whole
 * transaction is undone. The recipients never come from the draft: the route computes them from
 * the audience the organiser confirmed in the form.
 */

export const DRAFT_GONE = () => say("draftGone")

export class DraftGoneError extends Error {
  constructor() {
    super(DRAFT_GONE())
    this.name = "DraftGoneError"
  }
}

type DraftDeleter = { mcpMessageDraft: { deleteMany(args: { where: { id: string; eventId: string; organizationId: string; expiresAt: { gt: Date } } }): Promise<{ count: number }> } }

/** Deletes the draft the message came from, or throws DraftGoneError; nothing to do without one. */
export async function consumeMcpDraft(tx: DraftDeleter, organizationId: string, eventId: string, draftId: string | undefined, now = new Date()): Promise<void> {
  if (!draftId) return
  const { count } = await tx.mcpMessageDraft.deleteMany({ where: { id: draftId, eventId, organizationId, expiresAt: { gt: now } } })
  if (count !== 1) throw new DraftGoneError()
}
