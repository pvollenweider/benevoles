// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * How long a pass holds a series (#1921): the hourly pass, or the creation pass on the personal
 * page. Well above a run's budget; a crashed pass frees the series when it ends.
 */
export const SERIES_LEASE_MS = 15 * 60 * 1000
