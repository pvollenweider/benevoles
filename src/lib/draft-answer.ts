// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { withChanges } from "@/i18n/changes"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import activity from "../../messages/fr/activity/planning/draft-answers.json"
import draftAnswers from "../../messages/fr/planning/draft-answers.json"
import type { EventKind } from "./event-kind"

// What the server answers and shows about the assignments prepared as drafts, in French until a request carries its language (#1981).
const texts = (messages: { draftAnswers: typeof draftAnswers }) => createTranslator({ locale: DEFAULT_LOCALE, messages, namespace: "draftAnswers" }) as unknown as ReturnType<typeof useTranslations<"draftAnswers">>
export const frenchDrafts = texts({ draftAnswers })
const forActivity = texts({ draftAnswers: withChanges(draftAnswers, activity) })

/** The same, in the words of the event's kind (#2049). */
export const draftTexts = (kind: EventKind) => (kind === "activite" ? forActivity : frenchDrafts)
