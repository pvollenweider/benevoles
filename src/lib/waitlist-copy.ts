// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * How long an offered spot stays reserved, in hours, cut short at the shift's start; a spot freed
 * less than an hour before the start is not offered (#946, see waitlistOfferExpiry).
 */
export const WAITLIST_OFFER_HOURS = 24
