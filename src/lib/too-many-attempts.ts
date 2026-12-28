// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The « too many attempts » state (heading « Réessaie dans une heure ») of the pages a personal link
 * opens: the connection opened too many unknown links (src/lib/token-rate-limit.ts), so the page
 * looks nothing up and says so. Its texts are `common.tooManyAttempts` in the catalogue, written for
 * someone who only clicked a link in an email (owner's wording, 17 November 2026): the same
 * whatever the link, they never say whether it exists and name no event, organisation or shift.
 */
export const TOO_MANY_ATTEMPTS = "tooManyAttempts" as const
