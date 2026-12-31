// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import type { ReactNode } from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import { formatCount } from "@/lib/usage-counters"
import { loadPlatformUsage, loadSignupFacts, loadSignupSources } from "@/lib/usage-stats"
import { signupSourceRows } from "@/lib/signup-source"
import { signupIndicatorRows } from "@/lib/signup-indicators"
import { observePastEvents } from "@/lib/past-event-retention-data"
import { PAST_EVENT_RETENTION_YEARS, pastEventRetentionMode } from "@/lib/past-event-retention"
import { loadOperatorActivity, type NextEventRow, type OperatorActivity } from "@/lib/operator-activity-data"
import { loadOperatorLoad } from "@/lib/operator-load-data"
import { busiestHourSentence, comparisonText, eventDatesLabel } from "@/lib/operator-activity"
import OperatorLoadChart from "@/components/super-admin/OperatorLoadChart"
import PastEventRetentionTable from "@/components/super-admin/PastEventRetentionTable"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("operatorStats"))("title") }
}

/** Anchor links of the in-page summary, in reading order. Each target is the section's heading id. */
const SECTIONS = [
  { id: "stats-events", title: "events.title" },
  { id: "stats-activity", title: "activity.title" },
  { id: "stats-event-load", title: "load.title" },
  { id: "stats-next-events", title: "next.title" },
  { id: "stats-cumulative", title: "ever.title" },
  { id: "stats-current", title: "now.title" },
  { id: "stats-signup", title: "signup.title" },
  { id: "stats-signup-source", title: "source.title" },
  { id: "stats-past-events", title: "past.title" },
] as const

/**
 * Platform usage for the super admin (#805): « Charge actuelle » (what weighs on the platform now)
 * then « Croissance et inscription » (what the counters say over time). Each section keeps one
 * short sentence; the secondary caveats live in a native « Comment ces chiffres sont calculés »
 * disclosure, so the page reads without nine intros of equal weight.
 *
 * #1415 adds the operator's load view: events happening now or soon, the registration rhythm
 * against the previous period, the busiest hour, the outbox and « Charge par jour », the stacked
 * shift bars and event line over a range centred on today. Computed on page load, no live refresh.
 * The chart carries its own period/event detail, then a single merged list of the 10 next events.
 */
export default async function StatsPage() {
  const [t, tUsage] = await Promise.all([getTranslations("operatorStats"), getTranslations("operatorUsage")])
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (session.user.role !== "super_admin") redirect("/admin/login")

  const [{ cumulative, current }, signupFacts, signupSources, pastEvents, operator, operatorLoad] = await Promise.all([
    loadPlatformUsage(),
    loadSignupFacts(),
    loadSignupSources(),
    observePastEvents(),
    loadOperatorActivity(),
    loadOperatorLoad(),
  ])
  const signup = signupIndicatorRows(t, signupFacts)

  return (
    <div className="space-y-8">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <p className="text-sm text-gray-700 mt-1">
          {t("intro")}
        </p>
      </div>

      <nav aria-label={t("nav.label")} className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
        <p className="text-xs font-medium text-gray-700">{t("nav.title")}</p>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="inline-flex min-h-6 items-center rounded text-sm text-blue-700 underline underline-offset-2 hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                {t(section.title, { years: PAST_EVENT_RETENTION_YEARS })}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="stats-load">
        <h2 id="stats-load" className="text-lg font-semibold text-gray-900">{t("groups.load")}</h2>
        <div className="mt-3 space-y-8">
          <EventCounts counts={operator.counts} />

          <ActivityPanel activity={operator.activity} />

          <section className="space-y-2" aria-labelledby="stats-event-load">
            <h3 id="stats-event-load" className="text-sm font-semibold text-gray-900">{t("load.title")}</h3>
            <p id="stats-event-load-intro" className="text-sm text-gray-700">
              {t("load.intro")}
            </p>
            <CalculationDetails topic={t("load.title")}>
              {t("load.details")}
            </CalculationDetails>
            <ViewTexts views={["operatorLoad"]}>
              <OperatorLoadChart data={operatorLoad} />
            </ViewTexts>
          </section>

          <NextEventsTable rows={operator.nextEvents} />
        </div>
      </section>

      <section aria-labelledby="stats-growth">
        <h2 id="stats-growth" className="text-lg font-semibold text-gray-900">{t("groups.growth")}</h2>
        <div className="mt-3 space-y-8">
          <UsageTable
            id="stats-cumulative"
            title={t("ever.title")}
            intro={t("ever.intro")}
            details={t("ever.details")}
            rows={cumulative.map((row) => ({ ...row, label: tUsage(`ever.${row.key}`) }))}
          />
          <UsageTable
            id="stats-current"
            title={t("now.title")}
            intro={t("now.intro")}
            rows={current.map((row) => ({ ...row, label: tUsage(`now.${row.key}`) }))}
          />
          <UsageTable
            id="stats-signup"
            title={t("signup.title")}
            intro={t("signup.intro")}
            details={t("signup.details")}
            rows={signup}
          />
          <UsageTable
            id="stats-signup-source"
            title={t("source.title")}
            intro={t("source.intro")}
            details={t("source.details")}
            rows={signupSourceRows(signupSources)}
          />
          <PastEventRetentionTable rows={pastEvents} mode={pastEventRetentionMode()} />
        </div>
      </section>
    </div>
  )
}

/** Native disclosure for the calculation detail: closed by default, all text still in the DOM. */
function CalculationDetails({ topic, children }: { topic: string; children: ReactNode }) {
  const t = useTranslations("operatorStats")
  return (
    <details className="text-sm text-gray-700">
      <summary className="w-fit cursor-pointer rounded font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        {t.rich("details", { topic, span: (chunks) => <span className="sr-only">{chunks}</span> })}
      </summary>
      <p className="mt-1 max-w-prose">{children}</p>
    </details>
  )
}

/** The five event counts, as a compact label/figure grid rather than a two-column table. */
function EventCounts({ counts }: { counts: OperatorActivity["counts"] }) {
  const t = useTranslations("operatorStats")
  const rows = [
    { key: "events_now", label: t("events.now"), value: counts.now },
    { key: "events_within7", label: t("events.within7"), value: counts.startingWithin7 },
    { key: "events_within30", label: t("events.within30"), value: counts.startingWithin30 },
    { key: "registrations_open", label: t("events.open"), value: counts.registrationsOpenNow },
    { key: "openings_within7", label: t("events.openings"), value: counts.registrationOpeningsNext7Days },
  ]
  return (
    <section className="space-y-2" aria-labelledby="stats-events">
      <h3 id="stats-events" className="text-sm font-semibold text-gray-900">{t("events.title")}</h3>
      <p id="stats-events-intro" className="text-sm text-gray-700">
        {t("events.intro")}
      </p>
      <CalculationDetails topic={t("events.title")}>
        {t("events.details")}
      </CalculationDetails>
      <dl
        aria-describedby="stats-events-intro"
        className="grid gap-x-6 gap-y-4 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm sm:grid-cols-2 lg:grid-cols-3"
      >
        {rows.map((row) => (
          <div key={row.key}>
            <dt className="text-gray-700">{row.label}</dt>
            <dd className="font-semibold tabular-nums text-gray-900">{formatCount(row.value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function ActivityPanel({ activity }: { activity: OperatorActivity["activity"] }) {
  const t = useTranslations("operatorStats")
  return (
    <section className="space-y-2" aria-labelledby="stats-activity">
      <h3 id="stats-activity" className="text-sm font-semibold text-gray-900">{t("activity.title")}</h3>
      <p id="stats-activity-intro" className="text-sm text-gray-700">
        {t("activity.intro")}
      </p>
      <CalculationDetails topic={t("activity.title")}>
        {t("activity.details")}
      </CalculationDetails>
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <table className="w-full text-sm" aria-describedby="stats-activity-intro">
          <caption className="sr-only">{t("activity.caption")}</caption>
          <thead className="bg-gray-50 text-left text-gray-700">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">{t("activity.period")}</th>
              <th scope="col" className="px-4 py-2 font-medium text-right">{t("activity.registrations")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("activity.comparison")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {activity.rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className="px-4 py-2 text-left font-normal text-gray-900">{t(`activity.rows.${row.key}`)}</th>
                <td className="px-4 py-2 text-right tabular-nums font-medium text-gray-900">{formatCount(row.current)}</td>
                <td className="px-4 py-2 text-gray-700">{comparisonText(t, row.comparison)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="grid gap-x-6 gap-y-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <dt className="font-normal text-gray-900">{t("activity.busiest")}</dt>
        <dd className="tabular-nums text-gray-700">{busiestHourSentence(t, activity.busiestHour)}</dd>
        <dt className="font-normal text-gray-900">{t("activity.outbox")}</dt>
        <dd className="tabular-nums text-gray-700">{formatCount(activity.outboxWaiting)}</dd>
      </dl>
    </section>
  )
}

function NextEventsTable({ rows }: { rows: NextEventRow[] }) {
  const t = useTranslations("operatorStats")
  return (
    <section className="space-y-2">
      <h3 id="stats-next-events" className="text-sm font-semibold text-gray-900">{t("next.title")}</h3>
      <p id="stats-next-events-intro" className="text-sm text-gray-700">
        {t("next.intro")}
      </p>
      <CalculationDetails topic={t("next.title")}>
        {t("next.details")}
      </CalculationDetails>
      <div
        role="region"
        aria-labelledby="stats-next-events"
        tabIndex={0}
        className="bg-white border border-gray-200 rounded-2xl overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <table className="w-full text-sm" aria-describedby="stats-next-events-intro">
          <caption className="sr-only">{t("next.caption")}</caption>
          <thead className="bg-gray-50 text-left text-gray-700">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">{t("next.event")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("next.dates")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("next.situation")}</th>
              <th scope="col" className="px-4 py-2 font-medium text-right">{t("next.shifts")}</th>
              <th scope="col" className="px-4 py-2 font-medium text-right">{t("next.registrations")}</th>
              <th scope="col" className="px-4 py-2 font-medium text-right">{t("next.fill")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-2 text-gray-700">{t("next.none")}</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="px-4 py-2 text-left font-normal">
                    <span className="block font-medium break-words text-gray-900">{row.title}</span>
                    <Link
                      href={`/super-admin/organizations/${row.organizationSlug}`}
                      className="mt-0.5 block w-fit text-xs break-words text-gray-600 underline underline-offset-2 rounded hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      {row.organizationName}
                      <span className="sr-only"> {t("next.orgPage")}</span>
                    </Link>
                  </th>
                  <td className="px-4 py-2 text-gray-700">{eventDatesLabel(row.startDate, row.endDate)}</td>
                  <td className="px-4 py-2 text-gray-700">{t(`next.situations.${row.situation}`)}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-gray-900">{row.shifts}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-gray-900">{row.registrations}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-gray-900">
                    {row.fillPercent === null ? (
                      <>
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">{t("next.noFill")}</span>
                      </>
                    ) : `${row.fillPercent} %`}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function UsageTable({ id, title, intro, details, rows }: { id: string; title: string; intro?: string; details?: ReactNode; rows: { key: string; label: string; value: string | number }[] }) {
  const t = useTranslations("operatorStats")
  return (
    <section className="space-y-2" aria-labelledby={id}>
      <h3 id={id} className="text-sm font-semibold text-gray-900">{title}</h3>
      {intro && <p id={`${id}-intro`} className="text-sm text-gray-700">{intro}</p>}
      {details && <CalculationDetails topic={title}>{details}</CalculationDetails>}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <table className="w-full text-sm" aria-describedby={intro ? `${id}-intro` : undefined}>
          <caption className="sr-only">{title}</caption>
          <thead className="bg-gray-50 text-left text-gray-700">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">{t("usage.indicator")}</th>
              <th scope="col" className="px-4 py-2 font-medium text-right">{t("usage.value")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row" className="px-4 py-2 text-left font-normal text-gray-900 break-words">{r.label}</th>
                <td className="px-4 py-2 text-right tabular-nums font-medium text-gray-900 break-words">{typeof r.value === "number" ? formatCount(r.value) : r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
