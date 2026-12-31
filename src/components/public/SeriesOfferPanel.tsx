"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import type { ComponentProps } from "react"
import type { SeriesOffer } from "@/lib/registration-series-copy"
import { useRhythm } from "@/components/public/useRhythm"
import { seriesPanelTexts } from "@/lib/series-texts"
import { requireTokenPath } from "@/lib/token-path"
import SeriesPanel from "./SeriesPanel"

/** The volunteer's panel « Venir chaque mardi » (#1921): the personal link's route and the catalogue's words. */
export default function SeriesOfferPanel({ token, offer, arrival = false, ...rest }: { token: string; offer: SeriesOffer } & Omit<ComponentProps<typeof SeriesPanel>, "offer" | "endpoint" | "texts">) {
  const t = useTranslations("series")
  return <SeriesPanel offer={offer} arrival={arrival} endpoint={requireTokenPath("/api/public/registrations", token, "/series")} texts={seriesPanelTexts(offer, arrival, t, useRhythm(), useTranslations("replies"))} {...rest} />
}
