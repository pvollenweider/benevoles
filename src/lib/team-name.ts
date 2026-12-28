// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * How a volunteer's page or email names the association: its own name, never « l'organisation »;
 * « l'équipe » when it is unknown (a converted page passes the catalogue's `common.team`). Use it only after « par », « chez », « avec », « entre toi et »
 * or as an object (« préviens Les Amis du Parc »): after « de » or « à » a name in « Le » or
 * « Les » would need a contraction, and as a subject a plural name would need another verb.
 */
export const teamNameOf = (name: string | null | undefined, unknown = "l'équipe"): string => name?.trim() || unknown
