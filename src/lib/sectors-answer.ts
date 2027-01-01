// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { withChanges } from "@/i18n/changes"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import activity from "../../messages/fr/activity/planning/sectors.json"
import sectors from "../../messages/fr/planning/sectors.json"
import type { EventKind } from "./event-kind"

// The words of the sectors in what the server itself writes (exports, printed sheets), in French until
// a request carries its language (#1981).
const texts = (messages: { sectors: typeof sectors }) => createTranslator({ locale: DEFAULT_LOCALE, messages, namespace: "sectors" }) as unknown as ReturnType<typeof useTranslations<"sectors">>
export const frenchSectors = texts({ sectors })
const forActivity = texts({ sectors: withChanges(sectors, activity) })

/** The same, in the words of the event's kind (#2049). */
export const sectorTexts = (kind: EventKind) => (kind === "activite" ? forActivity : frenchSectors)
