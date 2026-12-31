// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { seriesDay, seriesUntil, type PreviewCounts, type SeriesPattern } from "@/lib/registration-series-copy"
import type { Rhythm } from "@/lib/rhythm-texts"

/**
 * The words of the « Séries » section of the registrations page (#1921), for the organiser: the
 * third person where the volunteer's page says « tu ». Pure, shared by the section and its tests.
 */

type Texts = ReturnType<typeof useTranslations<"organiserSeries">>

type Slot = { person: string; pattern: SeriesPattern; roleName: string; startTime: string; endTime: string }
const slotOf = (rhythm: Rhythm, s: Slot) => ({ person: s.person, rhythm: rhythm(s.pattern), role: s.roleName, start: s.startTime, end: s.endTime })

/** « Claire Martin, chaque mardi, Caisse 17:00–20:00, jusqu'au 30 juin, 8 dates à venir »: read as one sentence. */
export function adminSeriesLine(t: Texts, rhythm: Rhythm, s: Slot & { untilDay: string; ahead: number }): string {
  return t("said.series", { ...slotOf(rhythm, s), day: seriesUntil(s.untilDay), count: s.ahead })
}

/** « Karim Benali, chaque samedi, Accueil 09:00–12:00, à partir du 3 janvier ». */
export function adminOfferLine(t: Texts, rhythm: Rhythm, o: Slot & { firstDay: string }): string {
  return t("said.offer", { ...slotOf(rhythm, o), day: seriesUntil(o.firstDay) })
}

/** What tells two identical buttons apart for a screen reader: « de Claire Martin, chaque mardi, Caisse ». */
export function adminSlotHint(t: Texts, rhythm: Rhythm, s: Slot): string {
  return t("said.slot", slotOf(rhythm, s))
}

/** The offer's button and the panel's confirm: « Inscrire chaque samedi ». */
export function adminSeriesActionLabel(t: Texts, rhythm: Rhythm, p: SeriesPattern): string {
  return t("said.action", { rhythm: rhythm(p) })
}

/** The panel's title names the person: several panels are opened in turn. */
export function adminOfferTitle(t: Texts, rhythm: Rhythm, o: Slot): string {
  return t("said.offerTitle", { rhythm: rhythm(o.pattern), person: o.person })
}

/** What the confirmation does, said before it. */
export function adminCommitText(t: Texts, rhythm: Rhythm, o: Slot, until: string): string {
  return t("said.commit", { ...slotOf(rhythm, o), day: seriesUntil(until) })
}

/** The preview, in the third person. */
export function adminPreviewText(t: Texts, c: PreviewCounts): string {
  const later = c.laterFrom ? t("said.preview.later", { day: seriesDay(c.laterFrom) }) : null
  const parts = (["free", "waiting", "full", "mine"] as const).flatMap((k) => (c[k] > 0 ? [t(`said.preview.${k}`, { count: c[k] })] : []))
  const line = c.total === 0 ? t("said.preview.none") : t("said.preview.line", { count: c.total, parts: parts.join(", ") })
  return [line, later].filter(Boolean).join(" ")
}

/** Said once the series is in place. */
export function adminCreatedMessage(t: Texts, person: string, p: { registered: number; waiting: number; requested: number; refused: number }, closed: boolean): string {
  if (closed) return t("said.created.closed", { person })
  const parts = [
    t("said.created.added", { count: p.registered }),
    p.waiting > 0 ? t("said.created.waiting", { count: p.waiting }) : null,
    p.refused > 0 ? t("said.created.refused", { count: p.refused }) : null,
  ].filter(Boolean)
  return t("said.created.line", { person, parts: parts.join(", ") })
}

/** The stop confirmation: what stops, and what the box would remove. */
export function adminStopText(t: Texts, s: { person: string; ahead: number; removable: number }, removeAhead: boolean): string {
  const base = t("said.stopping.noMore", { person: s.person })
  if (s.ahead === 0) return base
  if (!removeAhead) return `${base} ${t("said.stopping.stay", { count: s.ahead })}`
  const kept = s.ahead - s.removable
  return `${base} ${kept > 0 ? t("said.stopping.removedKept", { count: s.removable, kept }) : t("said.stopping.removed", { count: s.removable })}`
}

export function adminRemoveAheadLabel(t: Texts, removable: number): string {
  return t("said.stopping.removeAhead", { count: removable })
}

export function adminStopConfirmLabel(t: Texts, removeAhead: boolean, removable: number): string {
  return removeAhead && removable > 0 ? t("said.stopping.confirmRemove", { count: removable }) : t("said.stopping.confirm")
}

export function adminStoppedMessage(t: Texts, person: string, r: { removed: number; kept: number }): string {
  if (r.removed > 0) return t("said.stopped.removed", { person, count: r.removed })
  return r.kept > 0 ? t("said.stopped.kept", { person, count: r.kept }) : t("said.stopped.plain", { person })
}

const fullName = (v: { firstName: string; lastName: string }) => `${v.firstName} ${v.lastName}`.trim()

/** Two people of the same name are told apart by their address: two identical lines are two people. */
export function personLabels<T extends { volunteerId: string; volunteer: { firstName: string; lastName: string; email: string | null } }>(rows: T[]): Map<string, string> {
  const byName = new Map<string, Set<string>>()
  for (const r of rows) {
    const n = fullName(r.volunteer)
    byName.set(n, (byName.get(n) ?? new Set()).add(r.volunteerId))
  }
  const out = new Map<string, string>()
  for (const r of rows) {
    const n = fullName(r.volunteer)
    out.set(r.volunteerId, (byName.get(n)!.size > 1 && r.volunteer.email) ? `${n} (${r.volunteer.email})` : n)
  }
  return out
}
