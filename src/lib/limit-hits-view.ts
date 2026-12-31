// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { kindLabel, type EmailLogTexts } from "@/lib/outbox-view"
import { textForCode } from "./text-for-code"

/**
 * What the super admin reads about sending limits reached (#1100): pure functions, no Prisma (the
 * rows come from src/lib/limit-hits-data.ts). Grouped by organisation, newest first; each limit in
 * plain French; held emails (queued, they leave when the window ends) apart from refused ones (they
 * did not leave), which matter more.
 */

/** How far back the organisations page looks, and what « recently » means for the marker. */
export const LIMIT_HITS_DAYS = 7

/** The anchor of the block on an organisation's page, target of the list's marker. */
export const LIMIT_HITS_ANCHOR = "plafonds-envoi"

type Texts = ReturnType<typeof useTranslations<"operatorLimits">>

/** A limit's name in plain French; an unknown name is shown as is rather than hidden. */
export function limitLabel(t: Texts, limit: string): string {
  return textForCode(t, "limits", limit) ?? t("otherLimit", { limit })
}

/** « 1 email retenu », « 3 emails retenus »; null when none. */
export function heldText(t: Texts, n: number): string | null {
  return n > 0 ? t("held", { count: n }) : null
}

/** « 1 refusé », « 2 refusés »; null when none. */
export function refusedText(t: Texts, n: number): string | null {
  return n > 0 ? t("refused", { count: n }) : null
}

/**
 * Whether the emails held for this organisation are still waiting: only what the outbox still
 * holds back is known, so « plus aucun en attente » never claims they all went (some may have
 * failed or been cancelled since).
 */
export function queueStatusText(t: Texts, stillHeld: number): string {
  return stillHeld === 0 ? t("queue.none") : t("queue.waiting", { count: stillHeld })
}

const parts = (d: Date, timeZone: string) => ({
  day: dateText(d, "fr", { timeZone, day: "numeric", month: "short" }),
  time: dateText(d, "fr", { timeZone, hour: "2-digit", minute: "2-digit" }),
})

/** « 23 oct. à 21:04 », « 23 oct. de 21:04 à 21:17 », or across days « du 23 oct. à 23:58 au 24 oct. à 00:01 ». */
export function limitHitWhen(t: Texts, firstAt: Date, lastAt: Date, timeZone: string): string {
  const a = parts(firstAt, timeZone)
  const b = parts(lastAt, timeZone)
  if (a.day !== b.day) return t("when.days", { fromDay: a.day, fromTime: a.time, untilDay: b.day, untilTime: b.time })
  if (a.time === b.time) return t("when.moment", a)
  return t("when.range", { day: a.day, start: a.time, end: b.time })
}

export type LimitHitRow = {
  id: string
  organizationId: string | null
  organization: { name: string; slug: string } | null
  limit: string
  kind: string | null
  heldCount: number
  refusedCount: number
  firstAt: Date
  lastAt: Date
}

export type LimitHitLine = {
  id: string
  label: string
  /** The email kind in plain French, null on rows recorded before it was kept. */
  kind: string | null
  when: string
  firstAt: string
  lastAt: string
  held: string | null
  refused: string | null
}

export type OrgLimitHits = {
  /** The organisation's id, or « platform » for emails outside any organisation. */
  key: string
  name: string
  /** Null for the platform: no page to link to. */
  slug: string | null
  /** Null when nothing was held (only refused emails): the queue has nothing to say then. */
  queueStatus: string | null
  stillHeld: number
  refusedTotal: number
  hits: LimitHitLine[]
}

/** « Heures de Zurich. »: the zone every time of the block is shown in, named once. */
export function zoneSentence(t: Texts, timeZone: string): string {
  const city = timeZone.split("/").pop()?.replace(/_/g, " ") || timeZone
  return t("zone", { city })
}

/**
 * One entry per organisation, the one that hit a limit last first, each with its hits newest
 * first. `stillHeld`: per organisation id (« platform » for null), emails still held in the queue.
 */
export function groupLimitHits(t: Texts, tLog: EmailLogTexts, rows: LimitHitRow[], stillHeld: Record<string, number>, timeZone: string): OrgLimitHits[] {
  const groups = new Map<string, { entry: OrgLimitHits; latest: number }>()
  const sorted = [...rows].sort((x, y) => y.lastAt.getTime() - x.lastAt.getTime())
  for (const r of sorted) {
    const key = r.organizationId ?? "platform"
    let g = groups.get(key)
    if (!g) {
      const waiting = stillHeld[key] ?? 0
      g = {
        latest: r.lastAt.getTime(),
        entry: {
          key,
          name: r.organization?.name ?? (t(r.organizationId ? "deletedOrg" : "platform")),
          slug: r.organization?.slug ?? null,
          queueStatus: queueStatusText(t, waiting),
          stillHeld: waiting,
          refusedTotal: 0,
          hits: [],
        },
      }
      groups.set(key, g)
    }
    g.entry.refusedTotal += r.refusedCount
    g.entry.hits.push({
      id: r.id,
      label: limitLabel(t, r.limit),
      kind: r.kind ? kindLabel(tLog, r.kind) : null,
      when: limitHitWhen(t, r.firstAt, r.lastAt, timeZone),
      firstAt: r.firstAt.toISOString(),
      lastAt: r.lastAt.toISOString(),
      held: heldText(t, r.heldCount),
      refused: refusedText(t, r.refusedCount),
    })
  }
  const anyHeld = new Set(rows.filter((r) => r.heldCount > 0).map((r) => r.organizationId ?? "platform"))
  return [...groups.values()]
    .sort((x, y) => y.latest - x.latest)
    .map((g) => (g.entry.stillHeld === 0 && !anyHeld.has(g.entry.key) ? { ...g.entry, queueStatus: null } : g.entry))
}
