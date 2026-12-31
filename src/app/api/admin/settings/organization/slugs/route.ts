// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { NextResponse } from "next/server"
import { frenchAnswers } from "@/i18n/answers"
import { requireOrgSession } from "@/lib/auth-guard"
import { adminActor, logOrgEvent } from "@/lib/org-log"

const say = frenchAnswers("settingsAnswers")

export async function GET() {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db, organizationId } = guard

  const [slugHistory, publishedEventCount] = await Promise.all([
    db.orgSlugHistory.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      select: { slug: true, createdAt: true },
    }),
    db.event.count({ where: { organizationId, publicStatus: "published" } }),
  ])

  return NextResponse.json({ slugHistory, hasPublishedEvents: publishedEventCount > 0 })
}

export async function DELETE(req: Request) {
  const guard = await requireOrgSession("owner")
  if (guard instanceof NextResponse) return guard
  const { db, organizationId, session } = guard

  const body = await req.json().catch(() => ({}))
  if (typeof body.slug !== "string" || !body.slug.trim()) {
    return NextResponse.json({ error: say("slug.missing") }, { status: 400 })
  }

  const slug = body.slug.trim()
  const removed = await db.orgSlugHistory.deleteMany({ where: { slug, organizationId } })
  // Links that still used this old address stop working: who removed it is kept.
  if (removed.count > 0) {
    await logOrgEvent({ organizationId, actor: adminActor(session), action: "organization.slug_alias_deleted", entityType: "Organization", entityId: organizationId, changes: { slug: { from: slug, to: null } } })
  }

  return NextResponse.json({ ok: true })
}
