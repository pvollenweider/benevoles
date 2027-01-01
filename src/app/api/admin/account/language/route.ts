// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { z } from "zod"
import { serverTexts } from "@/i18n/answers"
import { DEFAULT_LOCALE, OFFERED_LANGUAGES } from "@/i18n/locales"
import { unstable_update } from "@/auth"
import { requireOrgSession } from "@/lib/auth-guard"
import { reportError } from "@/lib/report-error"

const common = serverTexts("commonAnswers")

const Body = z.object({ language: z.enum([DEFAULT_LOCALE, ...OFFERED_LANGUAGES]).nullable() })

/**
 * PATCH /api/admin/account/language (#1981): the signed-in organiser's own language, or null for the
 * browser's. Never another account's: the row is the session's own, in the session's organisation.
 * The session of this browser takes it at once; another one at its next page (LanguageCatchUp).
 */
export async function PATCH(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const id = guard.session.user.id
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: common("invalidRequest") }, { status: 400 })
  // A super admin looking at an organisation has no account in it: no row, 404.
  const { count } = id ? await guard.db.adminUser.updateMany({ where: { id, organizationId: guard.organizationId }, data: { language: parsed.data.language } }) : { count: 0 }
  if (count === 0) return NextResponse.json({ error: common("accountNotFound") }, { status: 404 })
  // No data: the session reads the account again (src/auth.ts). Saved all the same if that fails.
  await unstable_update({}).catch(reportError("account.language"))
  return NextResponse.json({ language: parsed.data.language })
}
