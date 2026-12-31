// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import type { ActionRecap } from "./action-recap"
import type { EventKind } from "./event-kind"

/** What the organiser reads about the kind of an event (#2049): the choice, and what changing it does. */

export const EVENT_KIND_TITLE = "Type d'événement"

export const EVENT_KIND_CHOICES: { value: EventKind; label: string; hint: string }[] = [
  { value: "benevolat", label: "Bénévolat", hint: "Des personnes viennent aider : une fête, une buvette, une permanence." },
  { value: "activite", label: "Activité", hint: "Des personnes viennent participer : un cours, un atelier, une sortie. Les textes automatiques ne parlent pas de bénévoles." },
]

export const eventKindLabel = (kind: EventKind): string => EVENT_KIND_CHOICES.find((c) => c.value === kind)!.label

/** What the change to `next` does, said before it is made. */
export function eventKindRecap(t: ReturnType<typeof useTranslations<"eventConfirmations">>, next: EventKind): ActionRecap {
  if (next === "activite") {
    return {
      title: t("eventKind.toActivity.title"),
      lead: t("eventKind.toActivity.lead"),
      groups: [{
        heading: t("eventKind.toActivity.hidden"),
        items: [t("eventKind.toActivity.charter"), t("eventKind.toActivity.pool"), t("eventKind.toActivity.tasks"), t("eventKind.toActivity.limits"), t("eventKind.toActivity.outside")],
      }],
      lines: [t("eventKind.toActivity.hours"), t("eventKind.registrationsStay"), t("eventKind.toActivity.ownTexts"), t("eventKind.toActivity.back"), t("logged")],
      confirmLabel: t("eventKind.toActivity.confirm"),
      cancelLabel: t("eventKind.toActivity.cancel"),
      danger: false,
    }
  }
  return {
    title: t("eventKind.toVolunteering.title"),
    lead: t("eventKind.toVolunteering.lead"),
    lines: [t("eventKind.toVolunteering.back"), t("eventKind.toVolunteering.charter"), t("eventKind.registrationsStay"), t("logged")],
    confirmLabel: t("eventKind.toVolunteering.confirm"),
    cancelLabel: t("eventKind.toVolunteering.cancel"),
    danger: false,
  }
}
