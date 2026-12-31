// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { createTranslator } from "use-intl/core"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import attendanceExport from "../../messages/fr/events/attendance-export.json"

// The attendance export is written by the server, in French until a request carries its language (#1981).
export const frenchAttendance = createTranslator({ locale: DEFAULT_LOCALE, messages: { attendanceExport }, namespace: "attendanceExport" }) as unknown as ReturnType<typeof useTranslations<"attendanceExport">>
