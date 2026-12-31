// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import HelpLink from "@/components/admin/HelpLink"
import ShiftAssistPanel from "@/components/admin/ShiftAssistPanel"
import { loadShiftAssist, type AssistShiftOption } from "@/lib/availability-assist-data"
import { dayLabel } from "@/lib/spoken-time"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shiftAssist"))("title") }
}

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

const nextDay = (s: AssistShiftOption) => s.endTime <= s.startTime
const figures = (s: AssistShiftOption) => ({ start: s.startTime, end: s.endTime, occupied: s.occupied, capacity: s.capacity })

/**
 * « Affecter selon les disponibilités » (#1146, lot B, beta): for one shift, who is free, who
 * already has hours, breaks and the workload verdict; the organiser adds people one by one. Only
 * for an event that uses dated availability. `?shift=` the shift, `?scope=all` every active member.
 */
export default async function AssignByAvailabilityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ shift?: string | string[]; scope?: string | string[] }> }) {
  const t = await getTranslations("shiftAssist")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  const q = await searchParams
  const shiftParam = Array.isArray(q.shift) ? q.shift[0] : q.shift
  const scope = (Array.isArray(q.scope) ? q.scope[0] : q.scope) === "all" ? "all" : "event"
  const data = await loadShiftAssist(ctx.db, id, shiftParam ?? null, scope)
  if (!data) notFound()

  const byDay = new Map<string, AssistShiftOption[]>()
  for (const s of data.shifts) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s])
  const base = `/admin/events/${id}/availability/assign`
  const shiftQuery = data.shift ? `shift=${encodeURIComponent(data.shift.id)}` : ""
  const otherScope = scope === "all" ? base + (shiftQuery ? `?${shiftQuery}` : "") : `${base}?${shiftQuery ? `${shiftQuery}&` : ""}scope=all`

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <HelpLink route="/admin/events/[id]/availability/assign" />
        <p className="text-sm text-gray-700 mt-1">
          {t("intro")}
        </p>
        <p className="text-sm text-gray-700 mt-1">
          {t.rich("wholePlanning", { link: (chunks) => <Link href={`/admin/events/${id}/availability/drafts`} className={linkClass}>{chunks}</Link> })}
        </p>
        {!data.collecting && <p className="mt-2 text-sm text-gray-800 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">{t("collectionStopped")}</p>}
      </div>

      {data.shifts.length === 0 ? (
        <p className="text-sm text-gray-700">{t.rich("noShift", { link: (chunks) => <Link href={`/admin/events/${id}/shifts`} className={linkClass}>{chunks}</Link> })}</p>
      ) : (
        <form method="get" action={base} className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <label htmlFor="assist-shift" className="block text-sm font-medium text-gray-700 mb-1">{t("shift.field")}</label>
            <select id="assist-shift" name="shift" defaultValue={data.shift?.id ?? ""} required className="input w-full">
              <option value="" disabled>{t("shift.choose")}</option>
              {[...byDay.entries()].map(([date, list]) => (
                <optgroup key={date} label={dayLabel(date)}>
                  {list.map((s) => <option key={s.id} value={s.id}>{t(nextDay(s) ? "shift.optionNextDay" : "shift.option", { name: s.name, ...figures(s) })}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          {scope === "all" && <input type="hidden" name="scope" value="all" />}
          <button type="submit" className="min-h-11 rounded-xl border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("shift.show")}</button>
        </form>
      )}

      {data.shift && (
        <>
          <section aria-labelledby="assist-shift-heading" className="bg-white border border-gray-200 rounded-xl p-4 space-y-1">
            <h2 id="assist-shift-heading" className="text-sm font-semibold text-gray-900">{data.shift.name}</h2>
            <p className="text-sm text-gray-700">{t(nextDay(data.shift) ? "shift.lineNextDay" : "shift.line", { day: dayLabel(data.shift.date), ...figures(data.shift) })}</p>
            {data.protection === "on" && <p className="text-sm text-gray-700">{t("protection.on")}</p>}
            {data.protection === "incomplete" && <p className="text-sm text-red-800">{t("protection.incomplete")}</p>}
          </section>
          <p className="text-sm text-gray-700">
            <span id="assist-scope">{t(scope === "all" ? "scope.all" : "scope.event", { already: data.alreadyOnShift })}</span>{" "}
            <Link href={otherScope} aria-describedby="assist-scope" className={linkClass}>
              {scope === "all" ? t("scope.seeEvent") : t("scope.seeAll")}
            </Link>
          </p>
          <ViewTexts views={["availabilityFit", "common", "shiftAssist", "shiftOverride"]}>
            <ShiftAssistPanel key={`${data.shift.id}-${scope}`} eventId={id} shift={{ id: data.shift.id, name: data.shift.name }} rows={data.rows} />
          </ViewTexts>
        </>
      )}
      <p className="text-sm"><Link href={`/admin/events/${id}/availability`} className={linkClass}>{t("back")}</Link></p>
    </div>
  )
}
