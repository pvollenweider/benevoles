// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale, semicolon } from "@/i18n/current"
import type { useTranslations } from "next-intl"
import { dateText } from "@/lib/dates"
import { fmtHour, fmtShortDate, type ShiftRef } from "./registrations-list"

/** The sentences of the registrations page: its counts and what is announced after an action (view `registrationList`). */
type Texts = ReturnType<typeof useTranslations<"registrationList">>
type AddedShift = Pick<ShiftRef, "roleName" | "label" | "date" | "startTime" | "endTime">

/** Proof of charter acceptance (#569) as shown under a registration in the admin list, e.g.
 * "Convention acceptée le 5 octobre 2026 à 14h32 (version en vigueur)". Built on the server, in the
 * organization's time zone, so the hour does not depend on the viewer. An older text is told apart
 * by the start of its hash, which the charter version table resolves back to the text. */
export function charterAcceptanceLabel(t: Texts, input: { acceptedAt: Date; hash: string | null; currentHashes: readonly string[]; timeZone: string }): string {
  const { acceptedAt, hash, currentHashes, timeZone } = input
  const day = dateText(acceptedAt, currentLocale(), { timeZone, day: "numeric", month: "long", year: "numeric" })
  const time = fmtHour(dateText(acceptedAt, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }))
  if (!hash) return t("charter.plain", { day, time })
  return currentHashes.includes(hash) ? t("charter.current", { day, time }) : t("charter.previous", { day, time, hash: hash.slice(0, 8) })
}

export function cancelAnnouncement(t: Texts, done: number, failed: number): string {
  return failed > 0 ? t("said.cancelledFailed", { count: done, failed }) : t("said.cancelled", { count: done })
}

export function leaderAnnouncement(t: Texts, succeeded: number, failed: number, withoutEmail: number): string {
  return [
    succeeded > 0 ? t("said.leaders", { count: succeeded }) : null,
    failed > 0 ? t("said.failed", { count: failed }) : null,
    withoutEmail > 0 ? t("said.leadersIgnored", { count: withoutEmail }) : null,
  ].filter(Boolean).join(" ")
}

const addedShift = (t: Texts, s: AddedShift) =>
  t("said.shift", { name: s.label !== s.roleName ? `${s.roleName}, ${s.label}` : s.roleName, date: fmtShortDate(s.date), start: fmtHour(s.startTime), end: fmtHour(s.endTime) })

/**
 * The registrations the organizer just added by hand (#918), each shift named, e.g. « Inscription de
 * Chloé Roy ajoutée : Bar, Soir, sam. 4 juil., de 18h30 à 20h. ». « ajoutée » agrees with
 * « inscription », so the sentence needs no « ·e », and commas replace the middle dot, which screen
 * readers read aloud (#574).
 */
export function manualAddManyAnnouncement(t: Texts, person: string, shifts: AddedShift[], outsideVolunteering = false): string {
  const added = shifts.length === 1
    ? t("said.added", { person, shift: addedShift(t, shifts[0]) })
    : t("said.addedMany", { person, count: shifts.length, shifts: shifts.map((s) => addedShift(t, s)).join(semicolon()) })
  // Said at the end, as its own sentence (#1929): the marker applies to every shift just added.
  return outsideVolunteering ? `${added} ${t("said.outside")}` : added
}

/** The sentence after « Marquer hors bénévolat » (#1929). `changed`: rows the server changed, out of `requested`. */
export function outsideVolunteeringMessage(t: Texts, outside: boolean, requested: number, changed: number): string {
  const left = Math.max(0, requested - changed)
  if (changed === 0) return t("said.outsideNone", { count: left })
  const done = t(outside ? "said.outsideOn" : "said.outsideOff", { count: changed })
  return left === 0 ? done : `${done} ${t("said.outsideLeft", { count: left })}`
}

/**
 * The counts under the heading of the registrations page, e.g. « 3 inscriptions actives, 2 en
 * liste d'attente, 1 demande à traiter » (#582): commas, not the « · » read « point », and real
 * plurals instead of « inscription(s) », « Aucune » for zero. The waiting list and the requests only
 * when there are any.
 */
export function registrationsSummary(t: Texts, c: { active: number; waiting: number; requested: number; unconfirmed?: number }): string {
  const unconfirmed = c.unconfirmed ?? 0
  return [
    t("summary.active", { count: c.active }),
    unconfirmed > 0 ? t("summary.unconfirmed", { count: unconfirmed }) : null,
    c.waiting > 0 ? t("summary.waiting", { count: c.waiting }) : null,
    c.requested > 0 ? t("summary.requested", { count: c.requested }) : null,
  ].filter(Boolean).join(", ")
}

export function resendAnnouncement(t: Texts, succeeded: number, failed: number): string {
  return failed > 0 ? t("said.resentFailed", { count: succeeded, failed }) : t("said.resent", { count: succeeded })
}
