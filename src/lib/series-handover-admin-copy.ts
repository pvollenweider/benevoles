// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The words of the organisers' « Passations de séries » panel (#1923, lot 5d-4), « vous ». Pure,
 * safe in the browser. Hours are written « de 18:00 à 22:00 » (a dash is read inconsistently).
 */

import { currentLocale } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "./dates"
import { clockTime } from "./gantt-utils"
import { absenceDay } from "./volunteer-absence-copy"
import type { HandoverRefusal } from "./series-handover"
import type { OrganiserHandover } from "./series-handover-admin"

type H = Pick<OrganiserHandover, "holderName" | "recipientName" | "recipientEmail" | "roleName" | "startTime" | "endTime" | "transfer" | "keptDuringWait" | "lastDay">

type Texts = ReturnType<typeof useTranslations<"swapApprovals">>

/** The person, by name once known, with the address they were reached at. */
export function recipientLabel(h: Pick<H, "recipientName" | "recipientEmail">): string {
  return h.recipientName ? `${h.recipientName} (${h.recipientEmail})` : h.recipientEmail
}
const recipientShort = (h: Pick<H, "recipientName" | "recipientEmail">) => h.recipientName ?? h.recipientEmail

export function handoverLead(t: Texts, h: H): string {
  return t("handover.lead", { holder: h.holderName, to: recipientLabel(h) })
}

/** « Bar, le mardi, de 18:00 à 22:00 », the weekday from the first date when there is one. */
export function handoverSlot(t: Texts, h: H): string {
  const hours = h.startTime && h.endTime ? { start: clockTime(h.startTime), end: clockTime(h.endTime) } : null
  const weekday = h.transfer[0] ? dateText(new Date(`${h.transfer[0]}T00:00:00Z`), currentLocale(), { timeZone: "UTC", weekday: "long" }) : ""
  if (hours) return weekday ? t("handover.slot.full", { role: h.roleName, weekday, ...hours }) : t("handover.slot.hours", { role: h.roleName, ...hours })
  return weekday ? t("handover.slot.weekday", { role: h.roleName, weekday }) : h.roleName
}


export function handoverDatesText(t: Texts, h: H, today: string): string {
  const to = recipientShort(h)
  if (h.transfer.length === 0) return t("handover.noDate", { to })
  const first = absenceDay(h.transfer[0], today)
  const last = absenceDay(h.transfer[h.transfer.length - 1], today)
  return h.transfer.length === 1 ? t("handover.dates.one", { to, first }) : t("handover.dates.many", { count: h.transfer.length, to, first, last })
}

/** Said in words, never by colour alone: dates kept by the holder because the decision waited. */
export function handoverKeptText(t: Texts, h: H, today: string): string | null {
  if (h.keptDuringWait.length === 0) return null
  const days = h.keptDuringWait.map((d) => absenceDay(d, today)).join(", ")
  return h.keptDuringWait.length === 1 ? t("handover.kept.one", { day: days, holder: h.holderName }) : t("handover.kept.many", { days, holder: h.holderName })
}

export function handoverDeadlineText(t: Texts, h: H, today: string): string {
  return t("handover.deadline", { day: absenceDay(h.lastDay, today) })
}

export function handoverOpenText(t: Texts, h: H, today: string): string {
  return t("handover.open", { holder: h.holderName, email: h.recipientEmail, day: absenceDay(h.lastDay, today) })
}

/** The buttons' names: the visible word first, then who and which slot, unique per item. */
export function handoverButtonSuffix(t: Texts, h: H): string {
  return t("handover.names", { holder: h.holderName, to: recipientShort(h), slot: handoverSlot(t, h) })
}

/** The dialog's lead: who, how many dates, and what happens. */
export function decisionLead(t: Texts, h: H, approve: boolean): string {
  const to = recipientShort(h)
  if (approve && h.transfer.length === 0) return t("handover.noDate", { to })
  return t(approve ? "handover.approve" : "handover.refuse", { holder: h.holderName, count: h.transfer.length, to })
}

/** Why the rules stopped a validation, for organisers. */
const REFUSALS: Record<HandoverRefusal, true> = {
  nothing_ahead: true, full: true, overlap: true, role_limit: true, workload: true, minimum_age: true, reserved: true, closed: true,
  assigned_only: true, already_on_shift: true, already_series: true, member_gone: true, absent: true,
}
const refusalWhy = (t: Texts, reason: string | null | undefined, who: string): string | null =>
  reason && Object.hasOwn(REFUSALS, reason) ? t(`handover.why.${reason as HandoverRefusal}`, { who }) : null

/** `session`: signed out meanwhile (401, 403); `error`: the server failed (5xx). */
export type DecisionAnswer = { kind: string; reason?: string }

/** What a decision did, said after it: `ok` false goes to the alert, never as a success. */
export function decisionMessage(t: Texts, h: H, answer: DecisionAnswer | null): { ok: boolean; text: string } {
  const to = recipientShort(h)
  if (!answer) return { ok: false, text: t("handover.answer.offline") }
  switch (answer.kind) {
    case "applied": return { ok: true, text: t("handover.answer.applied", { to, holder: h.holderName }) }
    case "declined": return { ok: true, text: t("handover.answer.declined", { holder: h.holderName }) }
    case "refused": return { ok: false, text: t("handover.answer.refused", { why: refusalWhy(t, answer.reason, to) ?? t("handover.why.other") }) }
    case "session": return { ok: false, text: t("handover.answer.session") }
    case "gone": case "not_found": return { ok: false, text: t("handover.answer.gone") }
    default: return { ok: false, text: t("handover.answer.failed") }
  }
}

/** The state of an ended handover, in words, first on its line. */
export function endedState(t: Texts, status: string, endReason: string | null): string {
  if (status === "applied" || status === "withdrawn") return t(`handover.ended.${status}`)
  if (status === "expired") return t(endReason === "approval_expired" ? "handover.ended.expiredApproval" : "handover.ended.expired")
  if (status === "refused") return t(endReason === "declined_by_organisation" ? "handover.ended.refusedByOrganisation" : "handover.ended.refused")
  if (status === "impossible") {
    const why = refusalWhy(t, endReason, t("handover.thePerson"))
    return why ? t("handover.ended.impossibleWhy", { why }) : t("handover.ended.impossible")
  }
  return t("handover.ended.other")
}
