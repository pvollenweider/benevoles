"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { colon, currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react"
import { certificateTotals, eventHourSummaries, hasParallelShifts, withinPeriod, type HourEntry } from "@/lib/volunteer-hours"
import { fmtDuration } from "@/lib/signup-recap"
import { announce } from "@/lib/announce"
import { focusFirstAvailableNextFrame, isFocusDropped } from "@/lib/focus-return"
import type { OrgLogo } from "@/lib/org-logo"
import OrgLogoImage from "@/components/OrgLogoImage"

export const CERTIFICATE_NOTE_MAX = 300

type Props = {
  memberId: string
  memberName: string
  organizationName: string
  /** The organization's logo (#300), above the title; its name stays written under it. */
  logo?: OrgLogo | null
  /** Every counted registration, unfiltered: the period is applied on the client, without a round trip. */
  entries: HourEntry[]
  defaultPeriod: { from: string; to: string }
  generatedAt: string
}

const fmtDay = (iso: string) => dateText(new Date(`${iso}T00:00:00Z`), currentLocale(), { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })

/**
 * The form (period, free text, planned-hours checkbox) and the certificate itself, on one page
 * (#556): the form and the on-screen warning are screen-only (`print:hidden`); the certificate
 * prints as shown. Changing the period or the checkbox only recomputes the preview — pure client
 * state, no server round trip — so generation is logged once, on an explicit click, not on every
 * keystroke or re-render.
 */
const PRINT_STYLE = `
  @media print {
    @page { size: A4 portrait; margin: 1.6cm; }
    .certificate table { page-break-inside: auto; break-inside: auto; }
    .certificate tr { page-break-inside: avoid; break-inside: avoid; }
    .certificate thead { display: table-header-group; }
  }
`

export default function CertificateView({ memberId, memberName, organizationName, logo, entries, defaultPeriod, generatedAt }: Props) {
  const t = useTranslations("certificate")
  const id = useId()
  const [from, setFrom] = useState(defaultPeriod.from)
  const [to, setTo] = useState(defaultPeriod.to)
  const [note, setNote] = useState("")
  const [includePlanned, setIncludePlanned] = useState(false)
  const [status, setStatus] = useState("")
  const [periodStatus, setPeriodStatus] = useState("")
  const [logging, setLogging] = useState(false)
  // A ref, not just the `logging` state: two clicks fired before React re-renders both close
  // over the same stale `logging === false` (aria-disabled doesn't block activation either), so
  // only a synchronously-updated ref actually stops the second one.
  const loggingRef = useRef(false)
  const generateButtonRef = useRef<HTMLButtonElement>(null)

  const validRange = from <= to
  const period = useMemo(() => (validRange ? { from, to } : { from: to, to: from }), [from, to, validRange])
  const filtered = useMemo(() => entries.filter((e) => withinPeriod(e.localDate, period)), [entries, period])
  const summaries = useMemo(() => eventHourSummaries(filtered), [filtered])
  // A left-early shift is a recorded participation, not a shift with no presence: it has its own
  // sentence after the total, never the "no presence recorded" warning (#1141).
  const unattested = useMemo(() => filtered.filter((e) => !e.attested && !e.endedEarly), [filtered])

  // Time on two shifts at once (a role cumulable with another shift, #986) counts once, also
  // between two events: the totals are the union, not the sum of the rows.
  const totals = useMemo(() => certificateTotals(filtered), [filtered])
  // On what the document shows: without the planned hours, only attested shifts can share time.
  const parallel = useMemo(() => hasParallelShifts(includePlanned ? filtered : filtered.filter((e) => e.attested)), [filtered, includePlanned])
  const totalAttested = totals.attestedMinutes
  const totalPlanned = totals.plannedWithoutPresenceMinutes
  const totalShifts = summaries.reduce((n, s) => n + s.shiftsCount, 0)
  // Participations ended before the end (#1141): a count, never hours. Its column exists only
  // when there is at least one to show, like the optional planned-hours column.
  const totalEndedEarly = totals.endedEarlyCount
  const showEndedEarly = totalEndedEarly > 0

  const sayPeriod = useEffectEvent(() => announce(setPeriodStatus, t(totalAttested === 60 ? "periodStatusOne" : "periodStatus", {
    count: totalShifts, attested: fmtDuration(totalAttested), from: fmtDay(period.from), to: fmtDay(period.to),
  })))
  // Announced after the period or the planned-hours checkbox changes, never on first render
  // (the document itself already shows these figures; this is only for screen-reader users who
  // don't re-read the whole preview after every change).
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    sayPeriod()
  }, [period.from, period.to, includePlanned, totalShifts, totalAttested, totalPlanned])

  // After the print dialog closes, focus can land nowhere (most browsers) or on <body>/<main>
  // (#554 convention, isFocusDropped): bring it back to the button that opened it.
  useEffect(() => {
    const onAfterPrint = () => {
      if (isFocusDropped(document.activeElement)) focusFirstAvailableNextFrame([generateButtonRef.current])
    }
    window.addEventListener("afterprint", onAfterPrint)
    return () => window.removeEventListener("afterprint", onAfterPrint)
  }, [])

  async function handleGenerate() {
    if (loggingRef.current) return
    loggingRef.current = true
    setLogging(true)
    try {
      await fetch(`/api/admin/members/${memberId}/certificate`, { method: "POST" })
    } catch {
      // The print still works even if the log write failed; logOrgEvent itself never throws server-side,
      // only a network error here could reach this catch.
    } finally {
      loggingRef.current = false
      setLogging(false)
      announce(setStatus, t("generated"))
      if (typeof window !== "undefined") window.print()
    }
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby={`${id}-settings`} className="print:hidden bg-white border border-gray-200 rounded-xl p-4 space-y-4">
        <h2 id={`${id}-settings`} className="text-base font-semibold text-gray-900">{t("settings")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-from`} className="block text-sm font-medium text-gray-800 mb-1">{t("from")}</label>
            <input
              id={`${id}-from`}
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              aria-invalid={!validRange}
              aria-describedby={!validRange ? `${id}-period-error` : undefined}
              className="w-full border border-gray-500 rounded-xl px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            />
          </div>
          <div>
            <label htmlFor={`${id}-to`} className="block text-sm font-medium text-gray-800 mb-1">{t("to")}</label>
            <input
              id={`${id}-to`}
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              aria-invalid={!validRange}
              aria-describedby={!validRange ? `${id}-period-error` : undefined}
              className="w-full border border-gray-500 rounded-xl px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            />
          </div>
        </div>
        {!validRange && (
          <p id={`${id}-period-error`} role="alert" className="text-sm text-red-700">
            {t("reversed")}
          </p>
        )}

        <div>
          <label htmlFor={`${id}-note`} className="block text-sm font-medium text-gray-800 mb-1">{t("note")}</label>
          <textarea
            id={`${id}-note`}
            rows={3}
            value={note}
            maxLength={CERTIFICATE_NOTE_MAX}
            aria-describedby={`${id}-note-hint`}
            onChange={(e) => setNote(e.target.value)}
            className="w-full border border-gray-500 rounded-xl px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          />
          <p id={`${id}-note-hint`} className="text-xs text-gray-600 mt-1">{t("noteHint", { count: note.length, max: String(CERTIFICATE_NOTE_MAX) })}</p>
        </div>

        <div className="flex items-start gap-2">
          <input
            id={`${id}-planned`}
            type="checkbox"
            checked={includePlanned}
            onChange={(e) => setIncludePlanned(e.target.checked)}
            aria-describedby={`${id}-planned-hint`}
            className="mt-0.5 h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500"
          />
          <div>
            <label htmlFor={`${id}-planned`} className="text-sm font-medium text-gray-800">{t("includePlanned")}</label>
            <p id={`${id}-planned-hint`} className="text-xs text-gray-600 mt-0.5">{t("includePlannedHint")}</p>
          </div>
        </div>

        {unattested.length > 0 && (
          <div role="status" className="border border-amber-300 bg-amber-50 rounded-xl p-3">
            <p className="text-sm font-medium text-amber-900">
              {t("notRecorded", { count: unattested.length })}
            </p>
            {/* list-disc keeps the browser's default list markers, so the implicit "list" role isn't stripped (Tailwind's preflight only removes it when list-style is none): no role="list" needed. */}
            <ul className="text-sm text-amber-900 mt-1 space-y-0.5 list-disc list-inside">
              {unattested.map((e) => (
                <li key={e.registrationId}>{e.eventTitle}{colon()}{e.roleName}{e.label && e.label !== e.roleName ? ` (${e.label})` : ""}, {fmtDay(e.localDate)}</li>
              ))}
            </ul>
          </div>
        )}

        <button
          ref={generateButtonRef}
          type="button"
          onClick={handleGenerate}
          aria-disabled={logging}
          className={`bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${logging ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {t("generate")}
        </button>
        <p role="status" className="sr-only">{status}</p>
        <p role="status" className="sr-only">{periodStatus}</p>
      </section>

      <article aria-labelledby={`${id}-title`} className="certificate bg-white border border-gray-200 rounded-xl p-6 print:border-0 print:rounded-none print:p-0">
        <style>{PRINT_STYLE}</style>
        {/* Grey when printed: the certificate is meant for black and white. */}
        {logo && <OrgLogoImage logo={logo} organizationName={organizationName} nameShownBeside maxWidth={180} maxHeight={64} tile={false} className="block mb-3 print:grayscale" />}
        <h1 id={`${id}-title`} className="text-2xl font-bold text-gray-900">{t("title")}</h1>
        <p className="text-sm text-gray-800 mt-2">{organizationName}</p>
        <p className="text-sm text-gray-800">{t.rich("volunteer", { memberName, strong: (chunks) => <strong>{chunks}</strong> })}</p>
        <p className="text-sm text-gray-800">{t("period", { from: fmtDay(period.from), to: fmtDay(period.to) })}</p>

        {summaries.length === 0 ? (
          <p className="text-sm text-gray-800 mt-4">{t("none")}</p>
        ) : (
          // The table scrolls inside its own region instead of widening the page at 320 px; the
          // print layout keeps the whole table.
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full text-sm border-collapse mt-4">
              <caption className="text-left text-sm font-semibold text-gray-900 mb-2">{t("table.caption", { from: fmtDay(period.from), to: fmtDay(period.to) })}</caption>
              <thead>
                <tr className="border-b-2 border-gray-400">
                  <th scope="col" className="text-left py-1 pr-2">{t("table.event")}</th>
                  <th scope="col" className="text-left py-1 pr-2">{t("table.postes")}</th>
                  <th scope="col" className="text-right py-1 pr-2">{t("table.shifts")}</th>
                  <th scope="col" className="text-right py-1 pr-2">{t("table.attested")}</th>
                  {showEndedEarly && <th scope="col" className="text-right py-1 pr-2">{t("table.endedEarly")}</th>}
                  {includePlanned && <th scope="col" className="text-right py-1">{t("table.planned")}</th>}
                </tr>
              </thead>
              <tbody>
                {summaries.map((s) => (
                  <tr key={s.eventId} className="border-b border-gray-200 align-top">
                    <td className="py-1 pr-2">{s.eventTitle}</td>
                    <td className="py-1 pr-2">{s.roles.join(", ")}</td>
                    <td className="py-1 pr-2 text-right">{s.shiftsCount}</td>
                    <td className="py-1 pr-2 text-right">
                      {s.noCheckIn ? t("table.notRecorded") : fmtDuration(s.attestedMinutes)}
                    </td>
                    {showEndedEarly && <td className="py-1 pr-2 text-right">{s.endedEarlyCount}</td>}
                    {includePlanned && <td className="py-1 text-right">{fmtDuration(s.plannedWithoutPresenceMinutes)}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gray-400 font-semibold">
                  <th scope="row" className="py-1 pr-2 text-left font-semibold" colSpan={2}>{t("table.total")}</th>
                  <td className="py-1 pr-2 text-right">{totalShifts}</td>
                  <td className="py-1 pr-2 text-right">{fmtDuration(totalAttested)}</td>
                  {showEndedEarly && <td className="py-1 pr-2 text-right">{totalEndedEarly}</td>}
                  {includePlanned && <td className="py-1 text-right">{fmtDuration(totalPlanned)}</td>}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {summaries.length > 0 && totalEndedEarly > 0 && (
          // Real text, in DOM order right after the total it qualifies and before the signature;
          // never hidden in print (at least text-gray-700). The number is given (#1141).
          <p className="text-sm text-gray-700 mt-3">
            {t("endedEarly", { count: totalEndedEarly })}
          </p>
        )}
        {summaries.length > 0 && parallel && (
          <p className="text-sm text-gray-800 mt-4">{t("parallel")}</p>
        )}

        {/* Always there (#1929): shown only when needed, it would disclose a paid place. */}
        {/* Always printed (#1929): shown only when needed, it would tell any reader that the person
            also held a paid place. */}
        <p className="text-sm text-gray-700 mt-3">{t("outsideNote")}</p>

        {note.trim() && (
          <div className="mt-4">
            <h2 className="text-sm font-semibold text-gray-900">{t("remark")}</h2>
            <p className="text-sm text-gray-800 whitespace-pre-wrap">{note}</p>
          </div>
        )}

        <p className="text-xs text-gray-700 mt-6">{t("generatedOn", { generatedAt })}</p>

        <div className="grid gap-6 sm:grid-cols-2 mt-8">
          <div>
            <p className="border-t border-gray-400 pt-1 text-sm text-gray-800 mt-10">{t("signature")}</p>
          </div>
          <div>
            <p className="border-t border-gray-400 pt-1 text-sm text-gray-800 mt-10">{t("signer")}</p>
          </div>
        </div>
      </article>
    </div>
  )
}
