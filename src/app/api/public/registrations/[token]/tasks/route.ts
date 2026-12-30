// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { isVolunteering } from "@/lib/event-kind"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { ORG_LIFECYCLE_SELECT, orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { readOwnTasks, setTaskDone, type TaskHolder } from "@/lib/poste-tasks-server"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { orgTimeZone } from "@/lib/time-zone"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed, type TokenUse } from "@/lib/token-rate-limit"
import { registrationToken } from "@/lib/token-vault"

/**
 * The tasks (#1928) of a personal link: GET the lists of the holder's confirmed shifts, POST one
 * task done or not on one of them. Private, never cached; same lookup limits as the page.
 */

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } })
const tooManyAttempts = () => json({ error: "Trop de tentatives. Réessaie dans une heure." }, 429)

type Ctx = { params: Promise<{ token: string }> }

async function resolve(req: Request, token: string, use: TokenUse): Promise<{ response: NextResponse } | { holder: TaskHolder; open: boolean }> {
  if (await tokenLookupsBlocked(req)) return { response: tooManyAttempts() }
  const row = await prisma.registration.findFirst({
    where: { ...registrationToken.where(token), status: { in: [...LIVE_STATUSES] } },
    select: {
      volunteerId: true,
      eventId: true,
      volunteer: { select: { erasedAt: true, mergedIntoId: true } },
      event: { select: { kind: true, publicStatus: true, personalDataAnonymizedAt: true, organization: { select: { timeZone: true, ...ORG_LIFECYCLE_SELECT } } } },
    },
  })
  if (!row) {
    await recordTokenMiss(req)
    return { response: json({ error: "Inscription introuvable ou déjà annulée." }, 404) }
  }
  if (!orgLinksOpen(row.event.organization)) return { response: orgUnavailableResponse() }
  if (!(await tokenUseAllowed(token, use))) return { response: tooManyAttempts() }
  return {
    holder: { volunteerId: row.volunteerId, eventId: row.eventId, timeZone: orgTimeZone(row.event.organization) },
    open: isVolunteering(row.event) && row.event.publicStatus !== "archived" && !row.event.personalDataAnonymizedAt && !row.volunteer.erasedAt && !row.volunteer.mergedIntoId,
  }
}

export async function GET(req: Request, { params }: Ctx) {
  const r = await resolve(req, (await params).token, "tasks")
  if ("response" in r) return r.response
  return json({ shifts: r.open ? await readOwnTasks(r.holder, new Date()) : [] })
}

const postSchema = z.object({ shiftId: z.string().min(1).max(100), taskId: z.string().min(1).max(100), done: z.boolean() })

export async function POST(req: Request, { params }: Ctx) {
  const parsed = postSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: "Demande invalide." }, 400)
  const r = await resolve(req, (await params).token, "task")
  if ("response" in r) return r.response
  const result = r.open ? await setTaskDone(r.holder.eventId, parsed.data, new Date(), r.holder.timeZone, r.holder) : "closed"
  if (result === "closed") return json({ error: "Tu ne peux plus cocher les tâches de ce créneau.", code: result }, 409)
  if (result === "no_task") return json({ error: "Cette tâche a été retirée de la liste.", code: result }, 409)
  return json({ done: parsed.data.done })
}
