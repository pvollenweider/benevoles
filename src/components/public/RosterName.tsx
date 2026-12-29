// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useRegistrantWord } from "@/components/public/RegistrantWordContext"
import type { ShiftRosterEntry } from "@/lib/shift-roster"
import { rosterSentence } from "@/lib/shift-roster-sentence"
import { rosterSpokenName, rosterVisibleName } from "@/lib/shift-roster-text"

/**
 * « Aline M. » shown (never wrapped before « M. »), « Aline, initiale M » spoken: French voices
 * read « M. » alone as « Monsieur » (#1068).
 */
export function RosterName({ name, spoken = rosterSpokenName(name) }: {
  name: string
  /** The spoken form in the page's language; French on the pages not converted yet (#648). */
  spoken?: string
}) {
  if (spoken === name) return <>{name}</>
  return (
    <>
      <span aria-hidden="true">{rosterVisibleName(name)}</span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}

/** A shift's roster in one sentence, printed and spoken forms (rosterSentence). */
export function RosterSummary({ entry, own }: { entry: ShiftRosterEntry | undefined; own: boolean }) {
  const t = useTranslations("eventSchedule")
  const word = useRegistrantWord()
  const printed = rosterSentence(entry, "printed", own, word, t)
  const spoken = rosterSentence(entry, "spoken", own, word, t)
  if (printed === spoken) return <>{printed}</>
  return (
    <>
      <span aria-hidden="true">{printed}</span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}
