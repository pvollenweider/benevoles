// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { orgTimeZone } from "@/lib/time-zone"
import { COMMITTED_STATUSES } from "@/lib/registration-capacity"
import { checkProposal, proposalOperationsSchema, sameBaseline } from "@/lib/mcp-change-proposals"
import { proposalMoment, proposalReview } from "@/lib/mcp-change-review"
import AssistantProposalReview from "@/components/admin/AssistantProposalReview"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("assistantProposal"))("pageTitle") }
}

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * Review of event changes an MCP assistant proposed (#1742, lot 5a). Everything shown is computed
 * here from the stored operations and the event as it is now; the checks run again, so a proposal
 * the event outgrew says so before the organiser tries to apply it.
 */
export default async function ProposalReviewPage({ params }: { params: Promise<{ id: string; proposalId: string }> }) {
  const t = await getTranslations("assistantProposal")
  const tReview = await getTranslations("assistantReview")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db, organizationId } = ctx
  const { id, proposalId } = await params

  const event = await db.event.findFirst({ where: { id }, select: { id: true, title: true, organization: { select: { timeZone: true } } } })
  if (!event) notFound()
  const now = new Date()
  const proposal = await db.mcpChangeProposal.findFirst({
    where: { id: proposalId, eventId: id, expiresAt: { gt: now } },
    select: { id: true, clientName: true, operations: true, baseline: true, revision: true, digest: true, createdAt: true },
  })

  if (!proposal) {
    return (
      <div className="space-y-4">
        <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("gone.title")}</h1>
        <p className="text-sm"><Link href={`/admin/events/${id}`} className={linkClass}>{t("backToEvent")}</Link></p>
        <p className="text-sm text-gray-800">
          {t.rich("gone.text", { link: (chunks) => <Link href={`/admin/events/${id}/log`} className={linkClass}>{chunks}</Link> })}
        </p>
      </div>
    )
  }

  const operations = proposalOperationsSchema.parse(proposal.operations)
  const check = await checkProposal(db, organizationId, id, operations, now)
  const blocked = !check.ok ? check.problems.map((p) => p.message) : sameBaseline(check.baseline, proposal.baseline) ? null : []

  const editedIds = operations.flatMap((o) => (o.op === "update_shift" ? [o.shiftId] : []))
  const asksQuestions = operations.some((o) => o.op === "create_question")
  const [shifts, sectors, counts, questions] = await Promise.all([
    editedIds.length
      ? db.shift.findMany({ where: { id: { in: editedIds }, eventId: id }, include: { sector: { select: { name: true } } } })
      : Promise.resolve([]),
    db.sector.findMany({ where: { eventId: id }, select: { id: true, name: true } }),
    editedIds.length
      ? db.registration.groupBy({ by: ["shiftId"], where: { shiftId: { in: editedIds }, status: { in: [...COMMITTED_STATUSES] } }, _count: { _all: true } })
      : Promise.resolve([]),
    asksQuestions ? db.eventQuestion.findMany({ where: { eventId: id, archivedAt: null }, select: { id: true, label: true } }) : Promise.resolve([]),
  ])
  const review = proposalReview(
    tReview,
    operations,
    shifts.map((s) => ({ ...s, sectorName: s.sector?.name ?? null })),
    sectors,
    Object.fromEntries(counts.map((c) => [c.shiftId, c._count._all])),
    questions,
  )

  return (
    <ViewTexts views={["assistantProposal"]}>
    <AssistantProposalReview
      eventId={id}
      eventTitle={event.title}
      proposalId={proposal.id}
      revision={proposal.revision}
      digest={proposal.digest}
      clientName={proposal.clientName}
      moment={proposalMoment(tReview, proposal.createdAt, orgTimeZone(event.organization))}
      review={review}
      blocked={blocked}
    />
    </ViewTexts>
  )
}
