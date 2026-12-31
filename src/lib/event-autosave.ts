// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

// Autosave status of the event edit form (#616): texts for each state and the announce policy.
// Pure so the Vitest below exercises it without rendering the form.

import { TOO_LONG_MESSAGE } from "./text-limits"
import type { useTranslations } from "next-intl"

/** The sentences of messages/fr/events/event-form.json. */
type Texts = ReturnType<typeof useTranslations<"eventForm">>

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; reason: "server" | "network" }

/** « 14h32 », « 9h » (no minutes when round), matching `fmtHour` elsewhere in the admin. */
export function formatSavedAt(date: Date): string {
  const h = date.getHours()
  const m = date.getMinutes()
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`
}

/** The small visible line, always one text for the current state. */
export function visibleSaveText(t: Texts, s: SaveState): string {
  switch (s.kind) {
    case "idle": return ""
    case "saving": return t("autosave.saving")
    case "saved": return t("autosave.saved", { time: s.at })
    case "error": return t("autosave.notSaved")
  }
}

/** The alert's detail, next to « Réessayer ». */
export function saveErrorText(t: Texts, reason: "server" | "network"): string {
  return t(`autosave.failed.${reason}`)
}

/** What the alert shows after a failed save: its sentence, and whether « Réessayer » makes sense. */
export type SaveFailure = { text: string; retry: boolean }

/**
 * The alert after a save the server did not accept (#1560). A 400 is a refused value, and sending
 * it again fails the same way: no « Réessayer », the next edit saves again.
 * - A rule of the route (« La date de fin ne peut pas précéder la date de début. ») or a text over
 *   its cap is written for the person: that sentence is shown, followed by the consequence.
 * - A failed schema parse answers with `details` and a sentence that lists field keys: the
 *   general refusal sentence instead.
 * The consequence is always said: the alert is the only place a screen reader hears that nothing was saved.
 * Anything else, or a 400 with no sentence, is a failure of the service: the general sentence,
 * with the retry.
 */
export function saveFailure(t: Texts, status: number, body: unknown): SaveFailure {
  const answer = body && typeof body === "object" ? (body as { error?: unknown; details?: unknown }) : {}
  const sentence = typeof answer.error === "string" ? answer.error.trim() : ""
  if (status !== 400 || !sentence) return { text: saveErrorText(t, "server"), retry: true }
  const forThePerson = answer.details === undefined || TOO_LONG_MESSAGE.test(sentence)
  return { text: t(forThePerson ? "autosave.refusedBecause" : "autosave.refused", { reason: sentence }), retry: false }
}

/**
 * OWNER DECISION D11 (b): announce « Modifications enregistrées. » for the first save after load,
 * and the first save after an error; later saves only update the visible time, silently.
 * `previous` is the save state's `kind` just before this success; `announcedOnce` tracks whether
 * a save has ever been announced yet.
 */
export function shouldAnnounceSaved(previous: SaveState["kind"], announcedOnce: boolean): boolean {
  return !announcedOnce || previous === "error"
}
