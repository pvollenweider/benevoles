// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { setTeamCalendar } from "@/lib/team-calendar-server"

const common = frenchAnswers("commonAnswers")
const say = frenchAnswers("accountAnswers")

const Body = z.object({ action: z.enum(["create", "stop"]) })

/**
 * POST /api/admin/account/calendar-feed (#1938): the signed-in owner or organiser creates, renews
 * (`create` again) or stops their own calendar address of the organisation. Never another
 * account's: the row is the session's own, in the session's organisation. A super admin has no
 * organisation account and no address.
 */
export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const adminUserId = guard.session.user.id
  if (!adminUserId || guard.session.user.role === "super_admin") {
    return NextResponse.json({ error: say("calendar.orgOnly") }, { status: 403 })
  }
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: common("invalidRequest") }, { status: 400 })
  const result = await setTeamCalendar(adminUserId, guard.organizationId, parsed.data.action)
  if (result === "not_found") return NextResponse.json({ error: common("accountNotFound") }, { status: 404 })
  return NextResponse.json({ address: result })
}
