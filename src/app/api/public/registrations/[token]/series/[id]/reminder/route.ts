// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from "zod"
import { orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { setSeriesReminder } from "@/lib/registration-series-page"
import { SERIES_REMINDER_CHOICES } from "@/lib/series-reminders"
import { json, notFound, seriesHolder, tooManyAttempts } from "../../holder"

/**
 * The reminders before the dates of a series, chosen from the personal page (#1933): none, or one
 * the day before. Only the link holder's own live series on this event. Private, never cached.
 */
const bodySchema = z.object({ mode: z.enum(SERIES_REMINDER_CHOICES) })

export async function POST(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  if (await tokenLookupsBlocked(req)) return tooManyAttempts()
  const { token, id } = await params
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: "Quelque chose n'a pas marché. Recharge la page, puis réessaie." }, 400)
  const h = await seriesHolder(token)
  if (!h) {
    await recordTokenMiss(req)
    return notFound()
  }
  if (!orgLinksOpen(h.event.organization)) return orgUnavailableResponse()
  if (!(await tokenUseAllowed(token, "series"))) return tooManyAttempts()
  if (h.volunteer.erasedAt || h.volunteer.mergedIntoId) return notFound()

  const saved = await setSeriesReminder({ volunteerId: h.volunteerId, eventId: h.eventId }, id.slice(0, 64), parsed.data.mode)
  if (!saved) return json({ error: "Cette série est introuvable ou arrêtée." }, 404)
  return json({ mode: parsed.data.mode })
}
