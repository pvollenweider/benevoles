// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The transaction of a bulk send (targeted or scheduled message, #1836). The outbox rows go in a
 * few statements and existing organisation links are read in one query, but a volunteer without
 * a link still gets it issued one by one: a first send to a thousand members took about 2.5 s on
 * a local database, so the default 5 seconds is too tight once the database is a network hop away.
 */
export const BULK_SEND_TRANSACTION = { timeout: 60_000, maxWait: 10_000 } as const
