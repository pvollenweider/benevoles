// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import cancelDeadline from "../../messages/fr/shared/cancel-deadline.json"

// The deadline in the emails and the refusals of the server, in French until they carry the person's language (#1981).
export const frenchCancelDeadline = createTranslator({ locale: DEFAULT_LOCALE, messages: { cancelDeadline }, namespace: "cancelDeadline" }) as unknown as ReturnType<typeof useTranslations<"cancelDeadline">>
