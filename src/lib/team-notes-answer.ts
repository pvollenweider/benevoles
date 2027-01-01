// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { viewTexts } from "@/i18n/spoken-texts"
import dayOf from "../../messages/fr/registrations/day-of.json"
import dayOfEnglish from "../../messages/en/registrations/day-of.json"
import { TEAM_NOTE_MAX, type TeamNoteProblem } from "./team-notes"

const say = viewTexts("dayOf", { fr: dayOf, en: dayOfEnglish })

/** Why an organiser's note was refused (#1928): the code « Jour J » says in its language, and the sentence for a page loaded before a deployment. */
export const refusedPosteNote = (code: TeamNoteProblem | "off" | "no_poste") => ({ error: say(`note.errors.${code}`, { max: TEAM_NOTE_MAX }), code })
