// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import HelpLink from "@/components/admin/HelpLink"
import DraftBoard from "@/components/admin/DraftBoard"
import { loadDraftBoard } from "@/lib/draft-board-data"
import { proposalAvailable } from "@/lib/proposal-page-data"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("draftBoard"))("title") }
}

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * « Affectations en brouillon » (#1146, lot C, beta): the person × day planning of an event that
 * uses dated availability. Drafts hold no place and send nothing until « Publier les affectations »
 * publishes them all at once. `?scope=all` every active member, `?day=` the day of the day view,
 * `?view=day` the day view on a wide screen too.
 */
export default async function DraftAssignmentsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ scope?: string | string[]; day?: string | string[]; view?: string | string[] }> }) {
  const t = await getTranslations("draftBoard")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  const q = await searchParams
  const scope = first(q.scope) === "all" ? "all" : "event"
  const data = await loadDraftBoard(ctx.db, id, scope)
  if (!data) notFound()
  const proposals = await proposalAvailable(ctx.db, ctx.organizationId, id)
  const wanted = first(q.day)
  const day = wanted && data.dates.includes(wanted) ? wanted : data.dates[0] ?? null
  const view = first(q.view) === "day" ? "day" : "grid"
  const base = `/admin/events/${id}/availability/drafts`

  return (
    <div data-admin-wide="" className="space-y-6">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <HelpLink route="/admin/events/[id]/availability/drafts" />
        <p className="max-w-[75ch] text-sm text-gray-700 mt-1">
          {t("intro")}
        </p>
        <p className="text-sm text-gray-700 mt-1">
          {t.rich("forOneShift", { link: (chunks) => <Link href={`/admin/events/${id}/availability/assign`} className={linkClass}>{chunks}</Link> })}
        </p>
        {proposals && <p className="text-sm text-gray-700 mt-1">{t.rich("forScope", { link: (chunks) => <Link href={`/admin/events/${id}/availability/proposal`} className={linkClass}>{chunks}</Link> })}</p>}
        {!data.collecting && <p className="mt-2 text-sm text-gray-800 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">{t("collectionStopped")}</p>}
        {data.protection === "incomplete" && <p className="mt-2 text-sm text-red-800">{t("protectionIncomplete")}</p>}
      </div>
      <ViewTexts views={["availabilityFit", "draftBoard"]}>
        <DraftBoard key={`${scope}-${view}`} eventId={id} board={data} day={day} view={view} scope={scope} basePath={base} proposals={proposals} />
      </ViewTexts>
    </div>
  )
}
