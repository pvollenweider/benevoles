// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Organizer-facing results of sending invitations and reminders (#597, #1105): read as a sentence,
// with agreement in number. The emails go through the outbox: they are « en cours d'envoi », never
// claimed as sent, and one held over a sending limit is not a failure. Zero parts are left out.

import type { useTranslations } from "next-intl"

type Texts = ReturnType<typeof useTranslations<"invitations">>

/** « 3 invités, 1 déjà invité, 4 emails en cours d'envoi, 1 sans email. 1 invitation pas renvoyée : … » */
export function inviteResultText(t: Texts, r: { invitedNew?: number; skippedExisting?: number; emailsQueued?: number; recentlySkipped?: number; membersWithoutEmail?: number }): string {
  const parts: string[] = []
  if (r.invitedNew) parts.push(t("results.invited", { count: r.invitedNew }))
  if (r.skippedExisting) parts.push(t("results.already", { count: r.skippedExisting }))
  if (r.emailsQueued) parts.push(t("results.queued", { count: r.emailsQueued }))
  if (r.membersWithoutEmail) parts.push(t("results.noEmail", { count: r.membersWithoutEmail }))
  const sentences = parts.length ? [`${parts.join(", ")}.`] : []
  if (r.recentlySkipped) sentences.push(t("results.recent", { count: r.recentlySkipped }))
  return sentences.join(" ")
}

/** « 12 relances en cours d'envoi. 3 personnes invitées ou relancées il y a moins de 48 heures ne sont pas relancées à nouveau. » */
export function remindResultText(t: Texts, r: { queued: number; recentlySkipped?: number; declinedSkipped?: number }): string {
  const sentences = [t("results.reminded", { count: r.queued })]
  if (r.recentlySkipped) sentences.push(t("results.recentlyReminded", { count: r.recentlySkipped }))
  if (r.declinedSkipped) sentences.push(t("results.notAvailable", { count: r.declinedSkipped }))
  return sentences.join(" ")
}

/** Under « Relancer » (#1105): why it reaches fewer people than « Sans réponse », or nobody yet. */
export function remindWaitHint(t: Texts, r: { eligible: number; recent: number }): string | null {
  if (r.recent === 0) return null
  return t(r.eligible === 0 ? "remindHint.nobody" : "remindHint.some", { count: r.recent })
}
