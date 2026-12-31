// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { frenchAnswers } from "@/i18n/answers"
import type { Messages } from "@/i18n/messages"
import { groupThousands } from "./text-limits"

/** The fields whose length is capped, named in messages/fr/workspace/common-answers.json. */
export type LimitedField = keyof Messages["commonAnswers"]["tooLong"]

const common = frenchAnswers("commonAnswers")

/** « La description : 20 000 caractères au maximum. » */
export const tooLong = (field: LimitedField, max: number): string => common(`tooLong.${field}`, { max: groupThousands(max) })
