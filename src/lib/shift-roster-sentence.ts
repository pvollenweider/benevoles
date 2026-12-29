// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { ScheduleTexts } from "./public-timeline"
import type { RegistrantWord } from "./registrant-word"
import type { ShiftRosterEntry } from "./shift-roster"
import { rosterNameParts, rosterVisibleName } from "./shift-roster-text"

/**
 * One shift's roster in a sentence, for the event page (list line, frise detail, a bar's
 * description): « Sur ce créneau : Aline M., Luc D. et 2 autres bénévoles. », « Avec toi : 3 autres
 * bénévoles, sans nom affiché. ». « autre » = other than the viewer, who is never counted. No entry =
 * nobody else confirmed there. Spoken: « Aline, initiale M », since French voices read « M. » alone
 * as « Monsieur ».
 */
export function rosterSentence(entry: Pick<ShiftRosterEntry, "names" | "othersCount"> | undefined, form: "printed" | "spoken", own: boolean, word: RegistrantWord, t: ScheduleTexts): string {
  const names = (entry?.names ?? []).map((n) => {
    if (form === "printed") return rosterVisibleName(n)
    const parts = rosterNameParts(n)
    return parts ? t("roster.spokenName", parts) : n
  })
  const count = entry?.othersCount ?? 0
  const lead = String(own)
  const text = names.length === 0
    ? count > 0 ? t("roster.others", { own: lead, word, count }) : t("roster.nobody", { own: lead })
    : count > 0
      ? t("roster.namesAndOthers", { own: lead, names: names.join(", "), word, count })
      : t("roster.names", { own: lead, names: names.length === 1 ? names[0] : t("roster.lastName", { names: names.slice(0, -1).join(", "), last: names[names.length - 1] }) })
  // Ends once: « … Élodie B. » keeps its initial's period.
  return text.endsWith(".") ? text : `${text}.`
}
