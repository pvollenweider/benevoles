// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { adminEventIdFromPath } from "./admin-next"
import { eventKindOf, type EventKind } from "./event-kind"
import { prisma } from "./prisma"

/**
 * The kind of the event an admin page is about (#2049), from the page's own address as the proxy
 * gives it: src/i18n/request.ts chooses the words of the whole page with it, so no page or
 * component has to. Only the kind is read, and only words depend on it: the page itself checks
 * who may open the event.
 */
export async function kindOfAdminPage(path: string | null): Promise<EventKind> {
  // The « Jour J » of a front-desk account has its own address, outside the event's pages.
  const id = adminEventIdFromPath(path?.replace(/^\/admin\/front-desk\/events\//, "/admin/events/"))
  if (!id) return eventKindOf(null)
  // A failed read must not take the page's texts down: the usual ones, and the page's own reads report the outage.
  const event = await prisma.event.findUnique({ where: { id }, select: { kind: true } }).catch(() => null)
  return eventKindOf(event?.kind)
}
