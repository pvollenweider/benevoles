// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import { loadHealth } from "@/lib/health-data"
import { healthHeadline, worstLevel, type HealthItem, type HealthLevel } from "@/lib/health-view"
import { getExactClientIp } from "@/lib/rate-limit"
import { APP_TIME_ZONE } from "@/lib/time-zone"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("operatorHealth"))("title") }
}

const LEVEL_STYLE: Record<HealthLevel, string> = {
  ok: "bg-green-100 text-green-900 border border-transparent",
  warn: "bg-amber-100 text-amber-900 border border-transparent",
  error: "bg-red-100 text-red-900 border border-transparent",
  unknown: "bg-gray-100 text-gray-800 border border-transparent",
}

/** Super-admin health page (#383): database, outbox, scheduled jobs, backups, migrations, configuration. */
export default async function HealthPage() {
  const t = await getTranslations("operatorHealth")
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (session.user.role !== "super_admin") redirect("/admin/login")

  const { items, version, gitSha, checkedAt } = await loadHealth(t, getExactClientIp({ headers: await headers() }))
  const worst = worstLevel(items)
  const groups: { key: string; title: string; ids: (id: string) => boolean }[] = [
    { key: "service", title: t("groups.service"), ids: (id) => id === "database" || id === "outbox" || id === "deferred-bounces" || id === "migrations" || id === "release" },
    { key: "server", title: t("groups.server"), ids: (id) => id.startsWith("server:") },
    { key: "jobs", title: t("groups.jobs"), ids: (id) => id.startsWith("job:") },
    { key: "config", title: t("groups.config"), ids: (id) => id.startsWith("config:") },
  ]

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <p className="text-sm text-gray-700 mt-1">
          <span className="sr-only">{t("overall")} </span>
          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium mr-2 ${LEVEL_STYLE[worst]}`}>{t(`levels.${worst}`)}</span>
          {healthHeadline(t, items)}
        </p>
        <p className="text-sm text-gray-600 mt-1">
          {t.rich(gitSha ? "checkedBuild" : "checked", {
            version,
            build: gitSha?.slice(0, 7) ?? "",
            time: () => <time dateTime={checkedAt.toISOString()}>{dateText(checkedAt, "fr", { timeZone: APP_TIME_ZONE, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>,
          })}
        </p>
      </div>

      {groups.map((g) => {
        const rows = items.filter((i) => g.ids(i.id))
        return (
          <section key={g.key} aria-labelledby={`health-${g.key}`} className="space-y-2">
            <h2 id={`health-${g.key}`} className="text-base font-semibold text-gray-900">{g.title}</h2>
            <ul role="list" className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
              {rows.map((i) => <Item key={i.id} item={i} />)}
            </ul>
          </section>
        )
      })}

      <p className="text-sm text-gray-600">
        {t.rich("heartbeat", { code: (chunks) => <code className="text-[0.9em]">{chunks}</code> })}
      </p>
    </div>
  )
}

function Item({ item }: { item: HealthItem }) {
  const t = useTranslations("operatorHealth")
  return (
    <li className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 items-start">
      <div>
        <p className="text-sm font-medium text-gray-900">{item.label}</p>
        <p className="text-sm text-gray-700 break-words">{item.detail}</p>
      </div>
      <span className={`inline-block self-start rounded-full px-2 py-0.5 text-xs font-medium ${LEVEL_STYLE[item.level]}`}>{t(`levels.${item.level}`)}</span>
    </li>
  )
}
