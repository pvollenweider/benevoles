// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { getOrgContext } from "@/lib/auth-guard"
import { hasLevel } from "@/lib/permissions"
import MemberMergeFlow from "@/components/admin/MemberMergeFlow"
import HelpLink from "@/components/admin/HelpLink"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const t = await getTranslations("memberMerge")
  const ctx = await getOrgContext()
  if (!ctx) return { title: t("titleAny") }
  const { id } = await params
  const m = await ctx.db.volunteer.findFirst({ where: { id }, select: { firstName: true, lastName: true } })
  return { title: m ? t("title", { firstName: m.firstName, lastName: m.lastName }) : t("titleAny") }
}

/** Entry point for a member merge (#600): owner only, irreversible. `?with=<otherId>` (#601, from
 * a « Doublons possibles » pair) preselects the second record so the flow starts at the preview —
 * validated here (same organization via the org-scoped `db`, not a tombstone, not `member` itself)
 * rather than trusted from the URL; an invalid or missing value just falls back to the picker. */
export default async function MemberMergePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ with?: string | string[] }> }) {
  const t = await getTranslations("memberMerge")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  const member = await ctx.db.volunteer.findFirst({ where: { id }, select: { id: true, firstName: true, lastName: true, email: true } })
  if (!member) notFound()

  const { with: withParam } = await searchParams
  const otherId = (Array.isArray(withParam) ? withParam[0] : withParam) || undefined
  let initialOther: { id: string; firstName: string; lastName: string; email: string | null } | undefined
  if (otherId && otherId !== member.id) {
    const candidate = await ctx.db.volunteer.findFirst({
      where: { id: otherId, mergedIntoId: null, erasedAt: null },
      select: { id: true, firstName: true, lastName: true, email: true },
    })
    if (candidate) initialOther = candidate
  }

  if (!hasLevel(ctx.session.user?.role, "owner")) {
    return (
      <div className="space-y-4 max-w-2xl">
        <Link href={`/admin/members/${member.id}`} className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <span aria-hidden="true">← </span>{t("backToMember")}
        </Link>
        <h1 className="text-xl font-bold text-gray-900">{t("ownersOnly")}</h1>
        <p className="text-sm text-gray-700">{t("askOwner")}</p>
      </div>
    )
  }

  return (
    <ViewTexts views={["memberMerge"]}>
    <div className="space-y-4">
      <Link href={`/admin/members/${member.id}`} className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        <span aria-hidden="true">← </span>{t("backToMember")}
      </Link>
      <h1 className="text-2xl font-bold text-gray-900">{t("title", { firstName: member.firstName, lastName: member.lastName })}</h1>
      <HelpLink route="/admin/members/[id]/merge" />
      <MemberMergeFlow member={member} initialOther={initialOther} />
    </div>
    </ViewTexts>
  )
}
