// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { Fragment } from "react"
import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import { loadDeactivatedForInactivity, loadExemptOrganizations, loadInactivityReport, SOON_DAYS } from "@/lib/org-inactivity-data"
import { erasureDate, erasureDue, inactivityMode, INACTIVITY_MONTHS, procedureSentences } from "@/lib/org-inactivity"
import { decideProcedure, FINAL_NOTICE_DAYS, MIN_DEACTIVATION_DAYS, REMINDER_GAP_DAYS } from "@/lib/org-inactivity-steps"
import { APP_TIME_ZONE } from "@/lib/time-zone"
import { noReachableAdmin, reachabilityNote } from "@/lib/admin-reachability"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("operatorInactivity"))("title") }
}

const day = (d: Date) => dateText(d, "fr", { timeZone: APP_TIME_ZONE, day: "numeric", month: "short", year: "numeric" })
/** A procedure's dates, in the organisation's own zone (#1114). */
const dayIn = (timeZone: string) => (d: Date) => dateText(d, "fr", { timeZone, day: "numeric", month: "short", year: "numeric" })

/**
 * The periodic check of #811 in report mode: the organisations it would write to soon, and why.
 * Nothing is sent, deactivated or deleted (`ORG_INACTIVITY=report`).
 */
export default async function InactivityPage() {
  const [t, tStatus] = await Promise.all([getTranslations("operatorInactivity"), getTranslations("operatorInactivityStatus")])
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (session.user.role !== "super_admin") redirect("/admin/login")

  const mode = inactivityMode()
  const now = new Date()
  const [rows, exempt, deactivated] = mode === "off" ? [[], [], []] : await Promise.all([loadInactivityReport(now), loadExemptOrganizations(), loadDeactivatedForInactivity()])
  const unreachable = rows.filter((r) => noReachableAdmin(r.reachability))
  // A procedure under way that cannot go on by itself (#1114): handled by hand, listed first.
  const isBlocked = (r: (typeof rows)[number]) => r.procedure !== null && r.assessment.state === "due" && decideProcedure(r.procedure, now).action === "blocked"
  const blocked = rows.filter(isBlocked)
  const note = (r: (typeof rows)[number]) => reachabilityNote(tStatus, r.reachability)

  return (
    <div className="space-y-6">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <p className="text-sm text-gray-700 mt-1">
          {t("intro", { months: INACTIVITY_MONTHS, reminder: REMINDER_GAP_DAYS, last: FINAL_NOTICE_DAYS, total: MIN_DEACTIVATION_DAYS })}
          {" "}
          {mode === "off" ? t("mode.off") : t(mode === "on" ? "mode.on" : "mode.report", { days: SOON_DAYS })}
        </p>
      </div>

      {mode !== "off" && blocked.length > 0 && (
        <p className="text-sm text-gray-900 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3">
          {blocked.length > 5 ? t("blocked.many", { count: blocked.length }) : t.rich("blocked.few", {
            count: blocked.length,
            organisations: () => blocked.map((r, i) => (
              <span key={r.id}>
                {i > 0 && ", "}
                <Link href={`/super-admin/organizations/${r.slug}`} className="underline">{r.name}</Link>
              </span>
            )),
          })}
        </p>
      )}

      {mode !== "off" && unreachable.length > 0 && (
        <p className="text-sm text-gray-900 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3">
          {t(mode === "on" ? "unreachable.on" : "unreachable.report", {
            count: unreachable.length,
            listed: unreachable.length <= 5 ? "yes" : "no",
            names: unreachable.map((r) => r.name).join(", "),
          })}
        </p>
      )}

      {mode !== "off" && (rows.length === 0 ? (
        <p className="text-sm text-gray-700">{t("none")}</p>
      ) : (
        <div tabIndex={0} role="region" aria-label={t("region")} className="bg-white border border-gray-200 rounded-2xl overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <table className="w-full text-sm">
            <caption className="sr-only">{t("caption")}</caption>
            <thead className="bg-gray-50 text-left text-gray-700">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">{t("columns.organisation")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t("columns.activity")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t("columns.event")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t("columns.used")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t("columns.admins")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{mode === "on" ? t("columns.step") : t("columns.stepObserved")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className="px-4 py-2 text-left font-normal">
                    <Link href={`/super-admin/organizations/${r.slug}`} className="text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{r.name}</Link>
                  </th>
                  <td className="px-4 py-2 text-gray-800 whitespace-nowrap">{r.lastActivityAt ? day(r.lastActivityAt) : t("never")}</td>
                  <td className="px-4 py-2 text-gray-800 whitespace-nowrap">{r.lastEventEnd ? day(r.lastEventEnd) : t("never")}</td>
                  <td className="px-4 py-2 text-gray-800">{r.everUsed ? t("yes") : t("neverUsed")}</td>
                  <td className="px-4 py-2 text-gray-900">
                    <span className="tabular-nums">{r.activeAdmins}</span>
                    {note(r) && (
                      <>
                        <span className="sr-only">, </span>
                        <span className={`block text-xs ${noReachableAdmin(r.reachability) ? "font-semibold text-red-800" : "text-gray-700"}`}>{note(r)}</span>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-2 text-gray-800 min-w-72">
                    {r.postponedUntil && r.postponedUntil.getTime() > now.getTime() && <>{t("step.postponed", { date: day(r.postponedUntil) })}{" "}</>}
                    {r.procedure && r.assessment.state === "due"
                      ? (
                        <>
                          {procedureSentences(tStatus, r.procedure, now, dayIn(r.timeZone)).map(({ key, values }, i) => (
                            <Fragment key={key}>
                              {i > 0 && " "}
                              {tStatus.rich(key, { ...values, strong: (chunks) => <span className="font-semibold text-red-800">{chunks}</span> })}
                            </Fragment>
                          ))}
                          {r.timeZone !== APP_TIME_ZONE && <>{" "}{t("step.zone", { zone: r.timeZone })}</>}
                          {mode === "report" && <>{" "}{t("step.paused")}</>}
                        </>
                      )
                      : r.assessment.state === "active"
                      ? t("step.first", { date: day(r.assessment.firstEmailAt) })
                      : r.assessment.nextStep
                      ? t("step.currentAndNext", { step: tStatus(`stages.${r.assessment.step}`), date: day(r.assessment.firstEmailAt), next: tStatus(`stagesInSentence.${r.assessment.nextStep.key}`), nextDate: day(r.assessment.nextStep.at) })
                      : t("step.current", { step: tStatus(`stages.${r.assessment.step}`), date: day(r.assessment.firstEmailAt) })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {mode !== "off" && deactivated.length > 0 && (
        <section aria-labelledby="inactivity-deactivated" className="space-y-2">
          <h2 id="inactivity-deactivated" className="text-base font-semibold text-gray-900">{t("deactivated.title")}</h2>
          <p className="text-sm text-gray-700">{t("deactivated.text")}</p>
          <ul className="list-disc pl-5 text-sm">
            {deactivated.map((o) => (
              <li key={o.id}>
                <Link href={`/super-admin/organizations/${o.slug}`} className="text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{o.name}</Link>
                {o.inactivityDeactivatedAt && <>{" : "}{t(erasureDue(o.inactivityDeactivatedAt, now) ? "deactivated.overdue" : "deactivated.since", { date: day(o.inactivityDeactivatedAt), erasure: day(erasureDate(o.inactivityDeactivatedAt)) })}</>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {mode !== "off" && exempt.length > 0 && (
        <section aria-labelledby="inactivity-exempt" className="space-y-2">
          <h2 id="inactivity-exempt" className="text-base font-semibold text-gray-900">{t("exempt.title")}</h2>
          <p className="text-sm text-gray-700">{t("exempt.text")}</p>
          <ul className="list-disc pl-5 text-sm">
            {exempt.map((o) => (
              <li key={o.id}>
                <Link href={`/super-admin/organizations/${o.slug}`} className="text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{o.name}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
