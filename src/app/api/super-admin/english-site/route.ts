// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchTexts } from "@/i18n/answers"
import { DEFAULT_LOCALE, ENGLISH, isLanguage } from "@/i18n/locales"
import { requireSuperAdmin } from "@/lib/auth-guard"
import { setLanguagePublished } from "@/lib/language-publication"

const say = frenchTexts("operatorAnswers")

/** Publishes or withdraws a language, English unless another one is named (#1981): super admin only, effective at once. */
export async function PUT(req: Request) {
  const guard = await requireSuperAdmin()
  if (guard instanceof NextResponse) return guard
  const body = (await req.json().catch(() => null)) as { open?: unknown; language?: unknown } | null
  const language = body?.language ?? ENGLISH
  if (typeof body?.open !== "boolean" || !isLanguage(language) || language === DEFAULT_LOCALE) return NextResponse.json({ error: say("englishSite") }, { status: 400 })
  return NextResponse.json({ open: await setLanguagePublished(language, body.open, guard.session.user) })
}
