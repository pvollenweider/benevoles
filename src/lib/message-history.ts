// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"

/**
 * History of targeted messages (#467): who wrote what, when, to whom, and how it was delivered.
 * The outbox is purged (sent rows every night, failed ones after 30 days), so each message keeps
 * counters of the rows the cleanup deleted; its delivery is those counters plus the rows still
 * in the outbox. Pure.
 */


type Texts = ReturnType<typeof useTranslations<"sentMessages">>

export type Delivery = { sent: number; failed: number; pending: number }

/** Counters frozen on the message plus the outbox rows that still exist. */
export function deliveryOf(frozen: { sentCount: number; failedCount: number }, live: { status: string }[]): Delivery {
  const count = (pred: (s: string) => boolean) => live.filter((r) => pred(r.status)).length
  return {
    sent: frozen.sentCount + count((s) => s === "sent"),
    failed: frozen.failedCount + count((s) => s === "failed"),
    pending: count((s) => s === "pending" || s === "sending"),
  }
}

/** « 12 envoyés, 1 en échec, 2 en attente », in words, zero parts left out (« Aucun envoi » if all zero). */
export function deliveryLabel(t: Texts, d: Delivery): string {
  const parts = [
    d.sent > 0 ? t("outcome.sent", { count: d.sent }) : null,
    d.failed > 0 ? t("outcome.failed", { count: d.failed }) : null,
    d.pending > 0 ? t("outcome.pending", { count: d.pending }) : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(", ") : t("outcome.none")
}

/**
 * What the cleanup adds to each message before deleting its outbox rows: per message, the sent
 * and failed rows about to go. Rows of other notifications (no message) are ignored.
 */
export function countsToFreeze(rows: { targetedMessageId: string | null; status: string }[]): Map<string, { sent: number; failed: number }> {
  const out = new Map<string, { sent: number; failed: number }>()
  for (const r of rows) {
    if (!r.targetedMessageId || (r.status !== "sent" && r.status !== "failed")) continue
    const c = out.get(r.targetedMessageId) ?? { sent: 0, failed: 0 }
    if (r.status === "sent") c.sent++
    else c.failed++
    out.set(r.targetedMessageId, c)
  }
  return out
}

export type PushResult = { pushRequested: boolean; pushDevices: number; pushSent: number; pushFailed: number }

/**
 * The push outcome of a message (#468), in words and apart from the emails; null when no push was
 * asked. Devices not yet answered are « en cours ».
 */
export function pushLabel(t: Texts, p: PushResult): string | null {
  if (!p.pushRequested) return null
  if (p.pushDevices === 0) return t("pushResult.noDevice")
  const pending = Math.max(0, p.pushDevices - p.pushSent - p.pushFailed)
  const parts = [
    t("pushResult.sent", { count: p.pushSent }),
    p.pushFailed > 0 ? t("pushResult.failed", { count: p.pushFailed }) : null,
    pending > 0 ? t("pushResult.pending", { count: pending }) : null,
  ].filter(Boolean)
  return t("pushResult.text", { count: p.pushDevices, result: parts.join(", ") })
}
