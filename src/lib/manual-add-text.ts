// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import type { ManualAddNotice } from "./manual-add-notice"
import { MEMBER_CHOICES_SHOWN, type MemberChoice, type ShiftRef } from "./registrations-list"
import { shiftsClash } from "./shift-overlap"

/** What the add form of the registrations page says (view `manualAdd`). */
type Texts = ReturnType<typeof useTranslations<"manualAdd">>

/** The line under the add button, read before submitting. */
export function manualAddNoticeSentence(t: Texts, notice: ManualAddNotice): string {
  return notice.send ? t("notice.send", { email: notice.email }) : t(`notice.${notice.reason}`)
}

/** « Aline Exemple, aline@example.org » — commas, read naturally by screen readers. */
export function memberChoiceLabel(t: Texts, m: MemberChoice): string {
  const name = `${m.firstName} ${m.lastName}${m.email ? `, ${m.email}` : ""}`
  return m.active ? name : t("member.inactive", { name })
}

/** The sentence announced after a member search of the add form. */
export function memberResultsSentence(t: Texts, found: number): string {
  if (found === 0) return t("search.noneSaid")
  if (found > MEMBER_CHOICES_SHOWN) return t("search.tooMany", { count: found, max: MEMBER_CHOICES_SHOWN })
  return t("search.count", { count: found })
}

/** Why the selected shift can't be added for that volunteer, or null. */
export function addConflictMessage(t: Texts, selected: ShiftRef | null, volunteerShifts: ShiftRef[] | undefined, eventOverlapsAllowed = false): string | null {
  if (!selected || !volunteerShifts) return null
  if (volunteerShifts.some((e) => e.id === selected.id)) return t("conflict.same")
  return volunteerShifts.some((e) => shiftsClash(selected, e, eventOverlapsAllowed)) ? t("conflict.hours") : null
}

/** A shift chosen in the add form that overlaps another one chosen in the same form (#918). */
export function chosenOverlapMessage(t: Texts, selected: ShiftRef | null, otherChosen: ShiftRef[], eventOverlapsAllowed = false): string | null {
  if (!selected) return null
  return otherChosen.some((o) => o.id !== selected.id && shiftsClash(selected, o, eventOverlapsAllowed)) ? t("conflict.chosen") : null
}
