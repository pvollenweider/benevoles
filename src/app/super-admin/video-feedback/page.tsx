// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import { prisma } from "@/lib/prisma"
import { RETENTION_DAYS } from "@/lib/retention"
import { loadVideoCatalog } from "@/lib/video-catalog-load"
import { summarizeFeedback } from "@/lib/video-feedback"
import { VIDEO_SORT_COLS } from "@/lib/super-admin-tables"
import { parseSortParam } from "@/lib/table-sort"
import VideoFeedbackTable from "@/components/super-admin/VideoFeedbackTable"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("operatorVideos"))("title") }
}

/**
 * Super-admin view of the « Cette vidéo vous a-t-elle été utile ? » answers (#646): Oui / Non /
 * total per video and revision, internal only (no public score). A regenerated video (new
 * revision in videos/catalog.json) gets its own row starting at zero; the older revision's row
 * stays visible while it has answers, never merged into the new one.
 */
export default async function VideoFeedbackPage({ searchParams }: { searchParams: Promise<{ tri?: string | string[] }> }) {
  const t = await getTranslations("operatorVideos")
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (session.user.role !== "super_admin") redirect("/admin/login")

  const grouped = await prisma.videoFeedback.groupBy({
    by: ["videoId", "revision", "useful"],
    _count: { _all: true },
  })
  const rows = summarizeFeedback(
    grouped.map((g) => ({ videoId: g.videoId, revision: g.revision, useful: g.useful, count: g._count._all })),
    loadVideoCatalog(),
  )
  const { tri } = await searchParams
  const totalAnswers = rows.reduce((sum, r) => sum + r.total, 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <p className="text-sm text-gray-700 mt-1">
          {t("intro", { days: RETENTION_DAYS.videoFeedback })}
        </p>
        <p className="text-sm text-gray-700 mt-1">{totalAnswers === 0 ? t("none") : t("total", { count: totalAnswers })}</p>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-gray-700">{t("noVideo")}</p>
      ) : (
      <ViewTexts views={["operatorVideos"]}>
        <VideoFeedbackTable rows={rows} initialSort={parseSortParam(tri, VIDEO_SORT_COLS)} />
      </ViewTexts>
      )}
    </div>
  )
}
