// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import { prisma } from "@/lib/prisma"
import { RETENTION_DAYS } from "@/lib/retention"
import { operatorActionLabel } from "@/lib/operator-log"
import { APP_TIME_ZONE } from "@/lib/time-zone"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("operatorJournal"))("title") }
}

/** How many decisions the page shows, most recent first. */
const SHOWN = 200

/**
 * The operator's decisions (#810): spaces validated, refused, suspended, deactivated or deleted,
 * and the sign-up block list. Read only; an entry outlives its space (src/lib/operator-log.ts).
 */
export default async function OperatorJournalPage() {
  const t = await getTranslations("operatorJournal")
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (session.user.role !== "super_admin") redirect("/admin/login")

  const entries = await prisma.operatorLog.findMany({ orderBy: { createdAt: "desc" }, take: SHOWN })

  return (
    <div className="space-y-6">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <p className="text-sm text-gray-700 mt-1">
          {t("intro", { count: SHOWN, days: RETENTION_DAYS.operatorLog })}
        </p>
      </div>

      {entries.length === 0 ? (
        <p className="text-sm text-gray-700">{t("none")}</p>
      ) : (
      // Focusable region so a keyboard user can scroll the table sideways on a narrow screen.
      <div tabIndex={0} role="region" aria-label={t("region")} className="bg-white border border-gray-200 rounded-2xl overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        <table className="w-full text-sm">
          <caption className="sr-only">{t("caption")}</caption>
          <thead className="bg-gray-50 text-left text-gray-700">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">{t("columns.date")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("columns.decision")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("columns.target")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("columns.reason")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("columns.by")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2 text-gray-800 whitespace-nowrap tabular-nums">
                  <time dateTime={e.createdAt.toISOString()}>{dateText(e.createdAt, "fr", { timeZone: APP_TIME_ZONE, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</time>
                </td>
                <th scope="row" className="px-4 py-2 text-left font-medium text-gray-900">{operatorActionLabel(t, e.action)}</th>
                <td className="px-4 py-2 text-gray-800 break-words">{e.target}</td>
                <td className="px-4 py-2 text-gray-800 break-words">{e.detail ?? <span className="text-gray-600">{t("noReason")}</span>}</td>
                <td className="px-4 py-2 text-gray-800">{e.actorLabel ?? <span className="text-gray-600">{t("unknown")}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  )
}
