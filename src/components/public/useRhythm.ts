"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useLocale, useTranslations } from "next-intl"
import { rhythmIn, type Rhythm } from "@/lib/rhythm-texts"

/** The rhythm of a regular activity, in the page's language. */
export function useRhythm(): Rhythm {
  const t = useTranslations("rhythm")
  return rhythmIn((key, values) => t(key, values as never), useLocale())
}
