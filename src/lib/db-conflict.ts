// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/** A deadlock or a serialization failure, as Prisma 7's pg adapter reports it (P2010 / P2034, 40P01 / 40001). */
export function isRetryableConflict(e: unknown): boolean {
  const err = e as { code?: unknown; meta?: { driverAdapterError?: { cause?: { originalCode?: unknown; kind?: unknown } } } } | null
  if (!err || typeof err !== "object") return false
  if (err.code === "P2034") return true
  const cause = err.meta?.driverAdapterError?.cause
  return cause?.originalCode === "40P01" || cause?.originalCode === "40001" || cause?.kind === "TransactionWriteConflict"
}

/**
 * Runs `attempt` again, at most three times in all, after a deadlock or a serialization failure
 * (#1852). Only for a whole transaction: its rows were rolled back, nothing of it remains.
 */
export async function retryOnConflict<R>(attempt: () => Promise<R>): Promise<R> {
  for (let n = 1; ; n++) {
    try {
      return await attempt()
    } catch (e) {
      if (n < 3 && isRetryableConflict(e)) continue
      throw e
    }
  }
}
