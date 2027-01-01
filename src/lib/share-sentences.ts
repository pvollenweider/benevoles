// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { serverTexts } from "@/i18n/answers"
import { eventKindOf } from "./event-kind"
import type { RegistrantWord } from "./registrant-word"

/**
 * The sentences of an organisation's page and of a shared link (#564, #773), on the server: they
 * follow the organisation's word (#1919) and the kind of the event (#2049), an activity looking for nobody.
 */
const say = (kind?: string | null) => serverTexts("sharePreview", eventKindOf(kind))

/** The title of the organisation's page, unless it has its own. `kind`: the organisation's default kind of event. */
export const orgHomeTitle = (word: RegistrantWord, kind?: string | null) => say(kind)("orgTitle", { word })

/** Under that title. */
export const orgHomeInvite = (kind?: string | null) => say(kind)("orgInvite")

/** The places left in an event of that page. */
export const placesLeft = (count: number, kind?: string | null) => say(kind)("places", { count })

/** What else that page says around its events. */
export const orgHomeWords = (key: "noEvent" | "comeBack" | "full" | "seeShifts", kind?: string | null) => say(kind)(key)

/** The first sentence of a shared event. « Cherche des membres » would read as a membership drive: « cherche du monde ». */
export const eventLead = (e: { organizationName: string; title: string; dates: string; word: RegistrantWord; kind?: string | null }) =>
  say(e.kind)("eventLead", { organisation: e.organizationName, event: e.title, dates: e.dates, word: e.word })

/** After the first sentence, when it fits. */
export const signUpInvite = () => say()("signUp")

/** After the event's own description, when it fits. */
export const wantedOn = (word: RegistrantWord, dates: string, kind?: string | null) => say(kind)("dates", { word, dates })

/** The description of an organisation's public page, when it is shared or found in a search. */
export const orgHomeDescription = (organizationName: string, word: RegistrantWord = "benevole", kind?: string | null) =>
  say(kind)("orgDescription", { organisation: organizationName, word })
