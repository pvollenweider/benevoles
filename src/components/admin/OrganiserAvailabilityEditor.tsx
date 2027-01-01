"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import type { ComponentProps } from "react"
import { NextIntlClientProvider } from "next-intl"
import form from "../../../messages/fr/personal/availability-form.json"
import organiser from "../../../messages/fr/personal/availability-form-organiser.json"
import AvailabilityEditor from "../AvailabilityEditor"

/** The person's texts, with the few that speak to the organisers (« vous ») in their place. */
const TEXTS = { availabilityForm: { ...form, ...organiser } satisfies typeof form }

/** The form of « Mes disponibilités », filled in by an organiser; in French, as the other admin screens. */
export default function OrganiserAvailabilityEditor(props: Omit<ComponentProps<typeof AvailabilityEditor>, "submitLabel" | "savedText">) {
  const t = useTranslations("eventAvailability")
  return (
    <NextIntlClientProvider locale="fr" messages={TEXTS}>
      <AvailabilityEditor {...props} submitLabel={t("correct.save")} savedText={t("correct.saved")} />
    </NextIntlClientProvider>
  )
}
