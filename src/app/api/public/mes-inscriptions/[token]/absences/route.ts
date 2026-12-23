// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { notFoundResponse, tooManyRequestsResponse } from "@/lib/api-error"
import { prisma } from "@/lib/prisma"
import { lookupOrgLink, type OrgLinkDb } from "@/lib/org-link"
import { orgLinksOpen } from "@/lib/org-lifecycle"
import { orgUnavailableResponse } from "@/lib/org-lifecycle-response"
import { orgTimeZone } from "@/lib/time-zone"
import { recordTokenMiss, tokenLookupsBlocked, tokenUseAllowed } from "@/lib/token-rate-limit"
import { ABSENCE_RANGE_ERRORS } from "@/lib/volunteer-absence"
import { endAbsence, saveAbsence } from "@/lib/volunteer-absence-server"

/**
 * The person's long absences from the organisation-wide page (#1923): POST declares one or
 * changes one (`absenceId`), DELETE ends one. The token resolves to (volunteer, organisation); an
 * absence id is only ever read inside that scope (src/lib/volunteer-absence-server.ts).
 */

const tooManyAttempts = () => tooManyRequestsResponse("Trop de tentatives. Réessaie dans une heure.")
const id = z.string().trim().min(1).max(100)
const saveSchema = z.object({ fromDay: z.string().max(10).optional(), untilDay: z.string().max(10), absenceId: id.optional() })
const endSchema = z.object({ absenceId: id })

async function resolve(req: Request, token: string) {
  if (await tokenLookupsBlocked(req)) return { response: tooManyAttempts() }
  const target = await lookupOrgLink(prisma as unknown as OrgLinkDb, token)
  if (!target) {
    await recordTokenMiss(req)
    return { response: notFoundResponse("Ce lien ne fonctionne plus.") }
  }
  if (!orgLinksOpen(target.organization)) return { response: orgUnavailableResponse() }
  if (!(await tokenUseAllowed(token, "absence"))) return { response: tooManyAttempts() }
  return { owner: { volunteerId: target.id, organizationId: target.organizationId }, timeZone: orgTimeZone(target.organization) }
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const parsed = saveSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Demande invalide." }, { status: 400 })
  const resolved = await resolve(req, token)
  if ("response" in resolved) return resolved.response

  const out = await saveAbsence({
    owner: resolved.owner,
    raw: { fromDay: parsed.data.fromDay, untilDay: parsed.data.untilDay },
    absenceId: parsed.data.absenceId,
    actor: { type: "volunteer" },
    timeZone: resolved.timeZone,
    now: new Date(),
  })
  if (out.kind === "not_found") return notFoundResponse("Absence introuvable.")
  if (out.kind === "invalid") return NextResponse.json({ error: ABSENCE_RANGE_ERRORS[out.error], code: out.error }, { status: 422 })
  return NextResponse.json({ absence: out.absence, cancelledIds: out.cancelledIds, kept: out.kept })
}

export async function DELETE(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const parsed = endSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Demande invalide." }, { status: 400 })
  const resolved = await resolve(req, token)
  if ("response" in resolved) return resolved.response
  const ended = await endAbsence(resolved.owner, parsed.data.absenceId, resolved.timeZone, new Date())
  if (!ended) return notFoundResponse("Absence introuvable ou déjà terminée.")
  return NextResponse.json({ success: true })
}
