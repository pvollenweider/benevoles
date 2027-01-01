// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Member activity (#488): a factual chronology of one member of the organisation, built only
 * from data that already exists (invitations, registrations, check-ins, sector-leader
 * assignments, the organisation's activity log). No score, no rating, no inference: facts with
 * their date and the event they belong to. Pure; the loader reads the sources.
 */

import { currentLocale } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { attendanceStateOf } from "./attendance-state"
import { textForCode } from "./text-for-code"

type Texts = ReturnType<typeof useTranslations<"memberFacts">>

export type ActivityFact = {
  at: Date
  kind: "invited" | "invite_used" | "invite_declined" | "shift_declined" | "registered" | "waitlisted" | "cancelled" | "present" | "absent" | "left_early" | "leader" | "profile" | "absence" | "handover"
  text: string
  eventId?: string
  eventTitle?: string
}

export type ActivitySources = {
  invites: { sentAt: Date; usedAt: Date | null; declinedAt: Date | null; event: { id: string; title: string } }[]
  /** « Je ne peux pas » answers for one shift (#1303), each with the shift they are about. */
  shiftDeclines: { declinedAt: Date; shift: { roleName: string; label: string; date: Date }; event: { id: string; title: string } }[]
  registrations: {
    createdAt: Date
    updatedAt: Date
    status: string
    checkedInAt: Date | null
    /** "absent" or "left_early" with the instant it was recorded (#1141); both null or missing otherwise. */
    attendanceStatus?: string | null
    attendanceAt?: Date | null
    /** A place held outside volunteering (#1929). */
    outsideVolunteering?: boolean
    shift: { roleName: string; label: string; date: Date }
    event: { id: string; title: string }
  }[]
  /** A poste (`roleName`) or, since #1169, a sector. */
  leaders: { createdAt: Date; roleName: string | null; sector?: { name: string } | null; event: { id: string; title: string } }[]
  /** `actorType` and `changes` read for the absence facts (#1923); optional for the others. */
  orgLog: { createdAt: Date; action: string; actorType?: string; changes?: unknown }[]
}

const day = (d: Date) => dateText(d, currentLocale(), { timeZone: "UTC", weekday: "short", day: "numeric", month: "long" })
const shiftName = (t: Texts, s: { roleName: string; label: string; date: Date }) => s.label !== s.roleName
  ? t("shift.named", { role: s.roleName, label: s.label, day: day(s.date) })
  : t("shift.plain", { role: s.roleName, day: day(s.date) })

const absenceDay = (key: unknown) => typeof key === "string" && /^\d{4}-\d{2}-\d{2}$/.test(key)
  ? dateText(new Date(`${key}T00:00:00Z`), currentLocale(), { timeZone: "UTC", weekday: "short", day: "numeric", month: "long", year: "numeric" })
  : null
const absenceSpan = (from: string | null, until: string | null) => from && until ? { length: from === until ? "one" : "span", from, until } : null

/**
 * An absence written to the org log (#1923): its dates and who wrote it, never a reason (there is
 * none). Null for any other action, or a row whose dates cannot be read.
 */
export function absenceFact(t: Texts, o: { action: string; actorType?: string; changes?: unknown }): string | null {
  if (!o.action.startsWith("member.absence_")) return null
  const c = (o.changes ?? {}) as { fromDay?: { from?: unknown; to?: unknown }; untilDay?: { from?: unknown; to?: unknown } }
  const by = o.actorType ?? "other"
  const after = absenceSpan(absenceDay(c.fromDay?.to), absenceDay(c.untilDay?.to))
  const before = absenceSpan(absenceDay(c.fromDay?.from), absenceDay(c.untilDay?.from))
  switch (o.action) {
    // « Enregistrée » by the organisation, « indiquée » by the member, as on the absence itself.
    case "member.absence_recorded": return after && t("absence.recorded", { ...after, by })
    case "member.absence_changed": return after && t("absence.changed", { ...after, by })
    case "member.absence_ended": {
      const last = absenceDay(c.untilDay?.to)
      return last && t("absence.ended", { day: last, by })
    }
    case "member.absence_deleted": return before && t("absence.deleted", { ...before, by })
    default: return null
  }
}

/**
 * A series handed over (#1923, lot 5d): given or received, with the number of dates. Null for any
 * other action.
 */
export function handoverFact(t: Texts, o: { action: string; changes?: unknown }): string | null {
  const dates = ((o.changes ?? {}) as { dates?: { to?: unknown } }).dates?.to
  const count = typeof dates === "number" && dates > 0 ? dates : 0
  if (o.action === "member.series_handover_given") return t("handover.given", { count })
  if (o.action === "member.series_handover_received") return t("handover.received", { count })
  return null
}

/** The member's facts, newest first. */
export function memberTimeline(t: Texts, s: ActivitySources): ActivityFact[] {
  const facts: ActivityFact[] = []
  for (const i of s.invites) {
    facts.push({ at: i.sentAt, kind: "invited", text: t("invited"), eventId: i.event.id, eventTitle: i.event.title })
    if (i.usedAt) facts.push({ at: i.usedAt, kind: "invite_used", text: t("inviteUsed"), eventId: i.event.id, eventTitle: i.event.title })
    // #558: not shown again if the person later registers from the same link (declinedAt is
    // cleared then) — this only ever reflects the current state, like the admin invitations list.
    if (i.declinedAt) facts.push({ at: i.declinedAt, kind: "invite_declined", text: t("inviteDeclined"), eventId: i.event.id, eventTitle: i.event.title })
  }
  for (const d of s.shiftDeclines) {
    facts.push({ at: d.declinedAt, kind: "shift_declined", text: t("shiftDeclined", { shift: shiftName(t, d.shift) }), eventId: d.event.id, eventTitle: d.event.title })
  }
  for (const r of s.registrations) {
    const base = { eventId: r.event.id, eventTitle: r.event.title }
    const shift = shiftName(t, r.shift)
    if (r.status === "waiting" || r.status === "offered") facts.push({ at: r.createdAt, kind: "waitlisted", text: t("waitlisted", { shift }), ...base })
    else facts.push({ at: r.createdAt, kind: "registered", text: t(r.outsideVolunteering ? "registeredOutside" : "registered", { shift }), ...base })
    if (r.status === "cancelled") facts.push({ at: r.updatedAt, kind: "cancelled", text: t("cancelled", { shift }), ...base })
    if (r.checkedInAt) facts.push({ at: r.checkedInAt, kind: "present", text: t("present", { shift }), ...base })
    const attendance = attendanceStateOf(r)
    // A departure recorded by an organizer (#1141): the arrival stays above it, the departure is
    // its own fact. An absence is never inferred from a missing check-in.
    if (attendance === "left_early" && r.attendanceAt) facts.push({ at: r.attendanceAt, kind: "left_early", text: t("leftEarly", { shift }), ...base })
    else if (attendance === "absent" && r.attendanceAt) facts.push({ at: r.attendanceAt, kind: "absent", text: t("absent", { shift }), ...base })
  }
  for (const l of s.leaders) facts.push({ at: l.createdAt, kind: "leader", text: l.roleName ? t("leader.role", { name: l.roleName }) : t("leader.sector", { name: l.sector?.name ?? "" }), eventId: l.event.id, eventTitle: l.event.title })
  for (const o of s.orgLog) {
    const text = textForCode(t, "actions", o.action)
    if (text) facts.push({ at: o.createdAt, kind: "profile", text })
    const absence = absenceFact(t, o)
    if (absence) facts.push({ at: o.createdAt, kind: "absence", text: absence })
    const handover = handoverFact(t, o)
    if (handover) facts.push({ at: o.createdAt, kind: "handover", text: handover })
  }
  return facts.sort((a, b) => b.at.getTime() - a.at.getTime())
}

/** A short factual summary: events taken part in and check-ins, never a score. */
export function activitySummary(t: Texts, s: ActivitySources): string {
  const events = new Set(s.registrations.filter((r) => r.status === "active").map((r) => r.event.id)).size
  const present = s.registrations.filter((r) => r.checkedInAt).length
  return t("summary", { events, present })
}
