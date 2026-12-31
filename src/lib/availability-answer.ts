// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import availabilityCollection from "../../messages/fr/events/availability-collection.json"
import availabilityFit from "../../messages/fr/planning/availability-fit.json"
import { absenceDetail, fitDetail, type AckMissing, type FitTexts } from "./availability-assist"
import type { CollectionTexts } from "./event-availability-text"

// The words the server itself answers or sends about availability, in French until a request carries its language (#1981).
export const frenchFit = createTranslator({ locale: DEFAULT_LOCALE, messages: { availabilityFit }, namespace: "availabilityFit" }) as unknown as FitTexts
export const frenchCollection = createTranslator({ locale: DEFAULT_LOCALE, messages: { availabilityCollection }, namespace: "availabilityCollection" }) as unknown as CollectionTexts

/** The shifts a refusal lists for the form: each one's availability as data and in words. */
export const outsideAnswer = (missing: readonly AckMissing[]) => missing.map(({ said, ...m }) => ({
  ...m, detail: "fromDay" in said ? absenceDetail(frenchFit, said) : fitDetail(frenchFit, said), label: frenchFit(`states.${m.state}`),
}))
