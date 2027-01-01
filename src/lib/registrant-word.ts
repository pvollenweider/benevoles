// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { RegistrantWord } from "./statuses"

/**
 * How an organisation calls the people who sign up (#1919), on the pages they see and in their
 * emails: « bénévole » (default) or « membre ». A closed list: the sentences of messages/fr follow it
 * with a `word` select. Organiser screens,
 * guides, PDFs, the hours certificate and the « convention des bénévoles » never change.
 *
 * Pure and client-safe. In a client component, read the word with useRegistrantWord().
 */

export type { RegistrantWord }

/** The stored value, or the default for anything unknown or missing. */
export const registrantWordOf = (value: string | null | undefined): RegistrantWord => (value === "membre" ? "membre" : "benevole")
