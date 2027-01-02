// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { readerTexts } from "@/i18n/current"

/**
 * French elision before a person's first name (#1146, independent review): « qu'Aline », « d'Emma »,
 * « que Lucas », « de Lucas ». Only before a vowel: a name starting with « h » or « y » keeps the
 * full word (« de Hugo », « de Yann »), since an aspirated h cannot be told from a silent one.
 */

const VOWEL = /^[aeiouàâäéèêëîïôöùûüœæ]/i

/** Whether a word elides before `next`: a first name, or a month (« d'août »). */
export const elidesBefore = (next: string) => VOWEL.test(next.trim())

/** « qu'Aline », « que Lucas »; « that Aline » in English. */
export const que = (next: string) => readerTexts({ fr: elidesBefore(next) ? `qu'${next.trim()}` : `que ${next.trim()}`, en: `that ${next.trim()}` })

/** « d'Emma », « de Lucas »; « of Emma » in English. */
export const de = (next: string) => readerTexts({ fr: elidesBefore(next) ? `d'${next.trim()}` : `de ${next.trim()}`, en: `of ${next.trim()}` })
