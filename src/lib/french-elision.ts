// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { isFrench } from "@/i18n/current"

/**
 * French elision before a person's first name (#1146, independent review): « qu'Aline », « d'Emma »,
 * « que Lucas », « de Lucas ». Only before a vowel: a name starting with « h » or « y » keeps the
 * full word (« de Hugo », « de Yann »), since an aspirated h cannot be told from a silent one.
 */

const VOWEL = /^[aeiouàâäéèêëîïôöùûüœæ]/i

/** Whether a word elides before `next`: a first name, or a month (« d'août »). */
export const elidesBefore = (next: string) => VOWEL.test(next.trim())

/** « qu'Aline », « que Lucas »; « that Aline » in English. */
export const que = (next: string) => (!isFrench() ? `that ${next.trim()}` : elidesBefore(next) ? `qu'${next.trim()}` : `que ${next.trim()}`)

/** « d'Emma », « de Lucas »; « of Emma » in English. */
export const de = (next: string) => (!isFrench() ? `of ${next.trim()}` : elidesBefore(next) ? `d'${next.trim()}` : `de ${next.trim()}`)
