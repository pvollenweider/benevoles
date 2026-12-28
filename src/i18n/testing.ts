// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { createTranslator } from "use-intl/core"
import { messagesFor } from "./messages"

/** next-intl/server in French for a server page's test: `vi.mock("next-intl/server", async () => (await import("@/i18n/testing")).frenchServer)`. */
export const frenchServer = {
  getLocale: async () => "fr",
  getMessages: async () => messagesFor("fr"),
  getTranslations: async (namespace: string) => createTranslator({ locale: "fr", messages: messagesFor("fr"), namespace: namespace as "waitlistOffer.page" }),
}
