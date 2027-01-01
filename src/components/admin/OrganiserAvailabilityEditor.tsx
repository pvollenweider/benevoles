"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextIntlClientProvider, useLocale, useTranslations } from "next-intl"
import type { ComponentProps } from "react"
import { readerTexts } from "@/i18n/current"
import type { AppLocale } from "@/i18n/locales"
import englishForm from "../../../messages/en/personal/availability-form.json"
import englishOrganiser from "../../../messages/en/personal/availability-form-organiser.json"
import form from "../../../messages/fr/personal/availability-form.json"
import organiser from "../../../messages/fr/personal/availability-form-organiser.json"
import AvailabilityEditor from "../AvailabilityEditor"

/** The person's texts, with the few that speak to the organisers (« vous ») in their place. */
const TEXTS = {
  fr: { availabilityForm: { ...form, ...organiser } satisfies typeof form },
  en: { availabilityForm: { ...englishForm, ...englishOrganiser } satisfies typeof form },
}

/** The form of « Mes disponibilités », filled in by an organiser, in the language of the other admin screens. */
export default function OrganiserAvailabilityEditor(props: Omit<ComponentProps<typeof AvailabilityEditor>, "submitLabel" | "savedText">) {
  const t = useTranslations("eventAvailability")
  const locale = useLocale() as AppLocale
  return (
    <NextIntlClientProvider locale={locale} messages={readerTexts(TEXTS, locale)}>
      <AvailabilityEditor {...props} submitLabel={t("correct.save")} savedText={t("correct.saved")} />
    </NextIntlClientProvider>
  )
}
