// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getLocale } from "next-intl/server"
import type { EventKind } from "@/lib/event-kind"
import type { AppLocale } from "./locales"
import { messagesFor, type Messages } from "./messages"

/**
 * The texts of a page about one event: in the page's language and for the event's kind (#2049). A
 * page that gives the browser a view with texts in messages/fr/activity/ reads it here, never with
 * `getMessages()`: a test checks it.
 */
export const eventMessages = async (kind: EventKind): Promise<Messages> => messagesFor((await getLocale()) as AppLocale, kind)
