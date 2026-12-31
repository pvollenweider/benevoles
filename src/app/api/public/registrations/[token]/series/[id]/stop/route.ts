// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { orgTimeZone } from "@/lib/time-zone"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { cancelledLinkSeries } from "@/lib/cancelled-link-series"
import { stopSeries } from "@/lib/registration-series-page"
import { json, notFound, seriesHolder, tooManyAttempts } from "../../holder"
import { refused } from "@/lib/route-replies"

/**
 * Stops a series from the personal page (#1921): no new date, and its dates still ahead cancelled
 * through the usual self-cancellation; a date past its deadline (#946) stays and is named. Only the
 * link holder's own series on this event. The link of a cancelled registration still stops them
 * while the person holds nothing ahead (cancelled-link-series.ts). Private, never cached.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  if (await tokenLookupsBlocked(req)) return tooManyAttempts()
  const { token, id } = await params
  const now = new Date()
  const h = await seriesHolder(token)
  const cancelled = h ? null : await cancelledLinkSeries(token, now)
  const organization = h?.event.organization ?? cancelled?.organization
  const who = h ? { volunteerId: h.volunteerId, eventId: h.eventId } : cancelled?.who
  if (!organization || !who) {
    await recordTokenMiss(req)
    return notFound()
  }
  if (!orgLinksOpen(organization)) return orgUnavailableResponse()
  if (!(await tokenUseAllowed(token, "series"))) return tooManyAttempts()

  const out = await stopSeries(who, id.slice(0, 64), orgTimeZone(organization), now, { onlyIfNothingAhead: !h })
  if (out.kind === "not_found") return json(refused("seriesStopped"), 404)
  return json({ cancelled: out.cancelled, kept: out.kept })
}
