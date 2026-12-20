// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Options of the transaction that builds a new event with its shifts and recurring permanences
 * (duplication and « depuis un modèle », #1848): all or nothing, so a failure midway leaves no
 * half-built draft. A long season of permanences writes thousands of shifts, past Prisma's
 * default 5 s.
 */
export const EVENT_BUILD_TRANSACTION = { timeout: 30_000, maxWait: 10_000 } as const
