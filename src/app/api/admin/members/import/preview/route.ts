// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { tooManyRequestsResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { rateLimit } from "@/lib/rate-limit"
import { analyseImport, readImportForm } from "@/lib/member-import-server"
import { parseOnDuplicate } from "@/lib/member-import-plan"

const say = frenchAnswers("memberAnswers")

/** Analyses a member file without writing anything (#464). The import then needs its hashes. */
export async function POST(req: Request) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard

  const rl = await rateLimit(`org:${organizationId}`, "member-import-preview", 30, 60 * 60 * 1000)
  if (!rl.ok) return tooManyRequestsResponse(say("import.tooManyPreviews"))

  const read = await readImportForm(req)
  if (!read.ok) return NextResponse.json({ error: read.error }, { status: read.status })
  const { form } = read
  const result = await analyseImport(form.get("file"), db, organizationId, parseOnDuplicate(form.get("onDuplicate")))
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result.analysis)
}
