// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { colon, currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { membersHref, registrationsHref, searchTerms, shiftHref, SEARCH_GROUP_LIMIT, SEARCH_MAX_LENGTH } from "@/lib/admin-search"
import { loadSearch } from "@/lib/admin-search-data"
import { formatShortDate } from "@/lib/utils"
import StatusBadge from "@/components/admin/StatusBadge"
import { clockTime } from "@/lib/gantt-utils"
import HelpLink from "@/components/admin/HelpLink"

export const dynamic = "force-dynamic"
type Search = { searchParams: Promise<{ q?: string | string[] }> }

const queryOf = (q: string | string[] | undefined) => (Array.isArray(q) ? q[0] : q ?? "").slice(0, SEARCH_MAX_LENGTH).trim()

// The query in the title: each results page is told apart in history and when announced.
export async function generateMetadata({ searchParams }: Search): Promise<Metadata> {
  const t = await getTranslations("adminSearch")
  const q = queryOf((await searchParams).q)
  return { title: q ? t("pageTitle", { query: q.slice(0, 60) }) : t("title") }
}

const linkClass =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

// Shift.date is stored as UTC midnight of the shift's day.
const shiftDay = (d: Date) => dateText(d, currentLocale(), { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })

function Group({ id, title, count, more, children }: { id: string; title: string; count: number; more: boolean; children: React.ReactNode }) {
  const t = useTranslations("adminSearch")
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h2 id={id} className="text-base font-semibold text-gray-900">
        {title} <span className="text-sm font-normal text-gray-600">({more ? t("first", { count }) : count})</span>
      </h2>
      {/* role="list": Safari/VoiceOver drops list semantics once Tailwind removes the bullets. */}
      <ul role="list" className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
        {children}
      </ul>
      {more && (
        <p className="text-sm text-gray-600">
          {t("limit", { limit: SEARCH_GROUP_LIMIT })}
        </p>
      )}
    </section>
  )
}

/** Admin global search (#377): volunteers, registrations, events and shifts of the organization. */
export default async function SearchPage({ searchParams }: Search) {
  const t = await getTranslations("adminSearch")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const q = queryOf((await searchParams).q)
  const terms = searchTerms(q)
  const results = terms.length > 0 ? await loadSearch(ctx.db, ctx.organizationId, terms) : null
  const total = results
    ? results.volunteers.items.length + results.registrations.items.length + results.events.items.length + results.shifts.items.length
    : 0

  return (
    <div className="space-y-6">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">
          {t("title")}
        </h1>
        <HelpLink route="/admin/search" />
      </div>

      <form role="search" aria-label={t("form.label")} action="/admin/search" className="flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-48">
          <label htmlFor="search-page-q" className="block text-sm font-medium text-gray-700 mb-1">
            {t("form.field")}
          </label>
          <input
            id="search-page-q"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={SEARCH_MAX_LENGTH}
            className="w-full border border-gray-500 rounded-lg px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
          />
        </div>
        <button
          type="submit"
          className="min-h-10 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {t("form.submit")}
        </button>
      </form>

      {!results ? (
        <p className="text-sm text-gray-600">
          {t.rich("intro", { kbd: (chunks) => <kbd className="px-1 border border-gray-500 rounded text-xs">{chunks}</kbd> })}
        </p>
      ) : total === 0 ? (
        <p className="text-sm text-gray-700">
          {t("none", { query: q })}
        </p>
      ) : (
        <>
          <p className="text-sm text-gray-700">
            {t("total", { count: total, query: q })}
          </p>

          {results.volunteers.items.length > 0 && (
            <Group id="search-volunteers" title={t("volunteers")} count={results.volunteers.items.length} more={results.volunteers.more}>
              {results.volunteers.items.map((v) => (
                <li key={v.id} className="px-4 py-3 text-sm flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <Link href={membersHref(v)} className={linkClass}>
                    {v.firstName} {v.lastName}
                  </Link>
                  {v.email && <span className="text-gray-600 break-all">{v.email}</span>}
                  {v.phone && <span className="text-gray-600">{v.phone}</span>}
                  {!v.active && <span className="text-xs text-gray-600">{t("inactive")}</span>}
                </li>
              ))}
            </Group>
          )}

          {results.registrations.items.length > 0 && (
            <Group id="search-registrations" title={t("registrations")} count={results.registrations.items.length} more={results.registrations.more}>
              {results.registrations.items.map((r) => (
                <li key={r.id} className="px-4 py-3 text-sm space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <Link href={registrationsHref(r.event.id, r.volunteer)} className={linkClass}>
                      {r.volunteer.firstName} {r.volunteer.lastName}
                      <span className="sr-only">{colon()}{r.event.title}</span>
                    </Link>
                    {r.status !== "active" && <StatusBadge status={r.status} />}
                  </div>
                  <p className="text-gray-600">
                    {r.event.title} · {r.shift.roleName} {r.shift.label} · {shiftDay(r.shift.date)}, {clockTime(r.shift.startTime)}–{clockTime(r.shift.endTime)}
                  </p>
                </li>
              ))}
            </Group>
          )}

          {results.events.items.length > 0 && (
            <Group id="search-events" title={t("events")} count={results.events.items.length} more={results.events.more}>
              {results.events.items.map((e) => (
                <li key={e.id} className="px-4 py-3 text-sm flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <Link href={`/admin/events/${e.id}`} className={linkClass}>
                    {e.title}
                  </Link>
                  <span className="text-gray-600">{formatShortDate(e.startDate)}</span>
                  <StatusBadge status={e.publicStatus} />
                </li>
              ))}
            </Group>
          )}

          {results.shifts.items.length > 0 && (
            <Group id="search-shifts" title={t("shifts")} count={results.shifts.items.length} more={results.shifts.more}>
              {results.shifts.items.map((s) => (
                <li key={s.id} className="px-4 py-3 text-sm space-y-1">
                  <Link href={shiftHref(s.event.id, s.id)} className={linkClass}>
                    {s.roleName} {s.label}
                    <span className="sr-only">{colon()}{s.event.title}, {shiftDay(s.date)}, {clockTime(s.startTime)}</span>
                  </Link>
                  <p className="text-gray-600">
                    {s.event.title} · {shiftDay(s.date)}, {clockTime(s.startTime)}–{clockTime(s.endTime)}
                  </p>
                </li>
              ))}
            </Group>
          )}
        </>
      )}
    </div>
  )
}
