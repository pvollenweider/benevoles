// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchTexts } from "@/i18n/answers"
import { requireSuperAdmin } from "@/lib/auth-guard"
import { setEnglishSite } from "@/lib/english-site-switch"

const say = frenchTexts("operatorAnswers")

/** Opens or closes the public site in English (#1981): super admin only, effective at once. */
export async function PUT(req: Request) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard
  const body = (await req.json().catch(() => null)) as { open?: unknown } | null
  if (typeof body?.open !== "boolean") return NextResponse.json({ error: say("englishSite") }, { status: 400 })
  return NextResponse.json({ open: await setEnglishSite(body.open, guard.session.user) })
}
