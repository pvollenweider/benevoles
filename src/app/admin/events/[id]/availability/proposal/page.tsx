// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import HelpLink from "@/components/admin/HelpLink"
import ProposalWorkspace from "@/components/admin/ProposalWorkspace"
import { loadProposalPage } from "@/lib/proposal-page-data"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("proposalRun"))("title") }
}

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * « Proposition d'affectations » (#1172, beta « assignmentProposals »): generate a proposed
 * planning written as draft assignments, follow the computation and read its result. Nothing is
 * published here: the drafts page publishes. `?run=` shows an earlier run.
 */
export default async function ProposalPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ run?: string | string[] }> }) {
  const t = await getTranslations("proposalRun")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  const q = await searchParams
  const data = await loadProposalPage(await getTranslations("common"), ctx.db, ctx.organizationId, id, first(q.run) ?? null)
  if (!data) notFound()
  const drafts = `/admin/events/${id}/availability/drafts`

  return (
    <div data-admin-wide="" className="space-y-6">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <HelpLink route="/admin/events/[id]/availability/proposal" />
        <p className="max-w-[75ch] text-sm text-gray-700 mt-1">
          {t("intro")}
        </p>
        <p className="text-sm text-gray-700 mt-1"><Link href={drafts} className={linkClass}>{t("backToDrafts")}</Link></p>
      </div>
      <ViewTexts views={["planningConfirmations", "proposalRun"]}>
        <ProposalWorkspace key={id} data={data} eventInfoHref={`/admin/events/${id}/edit`} draftsHref={drafts} basePath={`/admin/events/${id}/availability/proposal`} />
      </ViewTexts>
    </div>
  )
}
