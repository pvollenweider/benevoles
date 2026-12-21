// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { orgTimeZone } from "@/lib/time-zone"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { stopSeries } from "@/lib/registration-series-page"
import { json, notFound, seriesHolder, tooManyAttempts } from "../../holder"

/**
 * Stops a series from the personal page (#1921): no new date, and its dates still ahead cancelled
 * through the usual self-cancellation; a date past its deadline (#946) stays and is named. Only the
 * link holder's own series on this event. Private, never cached.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  if (await tokenLookupsBlocked(req)) return tooManyAttempts()
  const { token, id } = await params
  const h = await seriesHolder(token)
  if (!h) {
    await recordTokenMiss(req)
    return notFound()
  }
  if (!orgLinksOpen(h.event.organization)) return orgUnavailableResponse()
  if (!(await tokenUseAllowed(token, "series"))) return tooManyAttempts()

  const out = await stopSeries({ volunteerId: h.volunteerId, eventId: h.eventId }, id.slice(0, 64), orgTimeZone(h.event.organization), new Date())
  if (out.kind === "not_found") return json({ error: "Cette série est introuvable ou déjà arrêtée." }, 404)
  return json({ cancelled: out.cancelled, kept: out.kept })
}
