// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { z } from "zod"
import { orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { orgTimeZone } from "@/lib/time-zone"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { registrationState } from "@/lib/registration-window"
import { createSeries, previewSeries, seriesOrigin, seriesUntilDay } from "@/lib/registration-series-page"
import { json, notFound, seriesHolder, tooManyAttempts } from "./holder"

/**
 * Sign-up to a series of dates from the personal page (#1921): `preview: true` says what the dates
 * already open hold, writing nothing; without it, the series is created and its open dates
 * produced. The personal link proves the person (#285); the registration the series starts from must
 * be theirs, on this event, on a shift of one of its rules. Private, never cached.
 */

const bodySchema = z.object({
  registrationId: z.string().min(1).max(64),
  /** Last day, "YYYY-MM-DD"; absent: until the rule's end. */
  untilDay: z.string().max(10).nullish(),
  preview: z.boolean().optional(),
})

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (await tokenLookupsBlocked(req)) return tooManyAttempts()
  const { token } = await params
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

  const now = new Date()
  if (!registrationState(h.event, now).open) return json({ error: "Les inscriptions sont fermées pour cet événement." }, 409)
  const who = { volunteerId: h.volunteerId, eventId: h.eventId }
  const origin = await seriesOrigin(who, parsed.data.registrationId)
  if (!origin) return json({ error: "Ce créneau ne se répète pas, ou n'est plus dans tes créneaux." }, 404)
  const untilDay = seriesUntilDay(parsed.data.untilDay, origin)
  if (untilDay === "invalid") return json({ error: "Choisis une date de fin entre la première date et la fin des créneaux répétés.", field: "untilDay" }, 400)
  const timeZone = orgTimeZone(h.event.organization)

  if (parsed.data.preview) return json({ preview: await previewSeries(who, origin, untilDay, timeZone, now) })

  const created = await createSeries(who, origin, untilDay, now)
  if (created.kind === "exists") return json({ error: "Tu suis déjà ce créneau." }, 409)
  const count = (o: string) => created.result.dates.filter((d) => d.outcome === o).length
  return json({
    seriesId: created.seriesId,
    produced: { registered: count("registered"), waiting: count("waiting"), requested: count("requested"), refused: count("refused") },
  }, 201)
}
