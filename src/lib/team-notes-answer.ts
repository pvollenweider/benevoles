// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import dayOf from "../../messages/fr/registrations/day-of.json"
import { TEAM_NOTE_MAX, type TeamNoteProblem } from "./team-notes"

const french = createTranslator({ locale: DEFAULT_LOCALE, messages: { dayOf }, namespace: "dayOf.note.errors" })

/** Why an organiser's note was refused (#1928): the code « Jour J » says in its language, and the French sentence for a page loaded before a deployment. */
export const refusedPosteNote = (code: TeamNoteProblem | "off" | "no_poste") => ({ error: french(code, { max: TEAM_NOTE_MAX }), code })
