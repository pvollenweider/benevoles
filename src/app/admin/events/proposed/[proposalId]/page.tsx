// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import Link from "next/link"
import { redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { orgTimeZone } from "@/lib/time-zone"
import { checkProposal, proposalOperationsSchema, sameBaseline } from "@/lib/mcp-change-proposals"
import { proposalMoment, proposalReview } from "@/lib/mcp-change-review"
import AssistantProposalReview from "@/components/admin/AssistantProposalReview"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("assistantProposal"))("pageTitleNewEvent") }
}

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * Review of a new event an MCP assistant proposed (#1742, lot 5b). Everything shown is computed here
 * from the stored operations; the checks run again (dates now past, the organisation's sectors
 * switched off), so a proposal that no longer holds says so before the organiser applies it.
 */
export default async function NewEventProposalPage({ params }: { params: Promise<{ proposalId: string }> }) {
  const t = await getTranslations("assistantProposal")
  const tReview = await getTranslations("assistantReview")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db, organizationId } = ctx
  const { proposalId } = await params

  const now = new Date()
  const [proposal, org] = await Promise.all([
    db.mcpChangeProposal.findFirst({
      where: { id: proposalId, eventId: null, expiresAt: { gt: now } },
      select: { id: true, clientName: true, operations: true, baseline: true, revision: true, digest: true, createdAt: true },
    }),
    db.organization.findFirst({ where: { id: organizationId }, select: { timeZone: true } }),
  ])

  if (!proposal) {
    return (
      <div className="space-y-4">
        <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("gone.title")}</h1>
        <p className="text-sm"><Link href="/admin/events" className={linkClass}>{t("backToEvents")}</Link></p>
        <p className="text-sm text-gray-800">{t("gone.newEventText")}</p>
      </div>
    )
  }

  const operations = proposalOperationsSchema.parse(proposal.operations)
  const check = await checkProposal(db, organizationId, null, operations, now)
  const blocked = !check.ok ? check.problems.map((p) => p.message) : sameBaseline(check.baseline, proposal.baseline) ? null : []
  const review = proposalReview(tReview, operations, [], [], {})

  return (
    <ViewTexts views={["assistantProposal"]}>
      <AssistantProposalReview
        eventId={null}
        eventTitle={review.event?.title ?? t("newEvent")}
        proposalId={proposal.id}
        revision={proposal.revision}
        digest={proposal.digest}
        clientName={proposal.clientName}
        moment={proposalMoment(tReview, proposal.createdAt, orgTimeZone(org))}
        review={review}
        blocked={blocked}
      />
    </ViewTexts>
  )
}
