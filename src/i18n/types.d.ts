// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { AppLocale } from "./locales"
import type { Messages } from "./messages"

declare module "next-intl" {
  interface AppConfig {
    Locale: AppLocale
    Messages: Messages
  }
}
