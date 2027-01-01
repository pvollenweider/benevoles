"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"
import { toMin, toMinEnd } from "@/lib/gantt-utils"
import { normalizeTime } from "@/lib/shifts-admin"
import { isValidClock } from "@/lib/shift-time"
import type { AdminRecurrence, RawShift } from "./shifts/types"
import { compareCodeUnits } from "@/lib/sort-order"
import { useRhythm } from "@/components/public/useRhythm"

const fmtDay = (iso: string) =>
  dateText(new Date(`${iso}T00:00:00Z`), currentLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" })

type Listed = { date: string; startTime: string; committed: number }

type Props = {
  recurrences: AdminRecurrence[]
  shifts: RawShift[]
  /** "YYYY-MM-DD" of today in the organisation's zone: the default « from » date. */
  today: string
  onShiftsChanged: (updated: RawShift[]) => void
  onShiftsStopped: (removedIds: string[], cancelledIds: string[]) => void
  onRuleChanged: (rule: AdminRecurrence | null, id: string) => void
  onAnnounce: (text: string) => void
}

/**
 * The recurring permanences of the event (#866), each with « Modifier à partir du… » and
 * « Arrêter à partir du… ». Nothing is removed silently: dates with people are listed and only
 * cancelled (volunteers told) after a second, explicit confirmation.
 */
export default function RecurrenceList({ recurrences, shifts, today, onShiftsChanged, onShiftsStopped, onRuleChanged, onAnnounce }: Props) {
  const t = useTranslations("shiftRepeat")
  const headingId = useId()
  if (recurrences.length === 0) return null
  return (
    <section aria-labelledby={headingId} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
      <h2 id={headingId} className="font-semibold text-gray-800">{t("rules.title")}</h2>
      <ul className="divide-y divide-gray-100">
        {recurrences.map((r) => (
          <RecurrenceItem key={r.id} rule={r} shifts={shifts} today={today} onShiftsChanged={onShiftsChanged} onShiftsStopped={onShiftsStopped} onRuleChanged={onRuleChanged} onAnnounce={onAnnounce} />
        ))}
      </ul>
    </section>
  )
}

function RecurrenceItem({ rule, shifts, today, onShiftsChanged, onShiftsStopped, onRuleChanged, onAnnounce }: Omit<Props, "recurrences"> & { rule: AdminRecurrence }) {
  const t = useTranslations("shiftRepeat")
  const rhythmOf = useRhythm()
  const id = useId()
  const [mode, setMode] = useState<"none" | "change" | "stop">("none")
  const changeBtn = useRef<HTMLButtonElement>(null)
  const stopBtn = useRef<HTMLButtonElement>(null)
  const ruleShifts = shifts.filter((s) => s.recurrenceId === rule.id && s.status !== "cancelled")
  const upcoming = ruleShifts.filter((s) => s.date >= today)
  const days = new Set(upcoming.map((s) => s.date)).size
  const firstUpcoming = upcoming.map((s) => s.date).sort(compareCodeUnits)[0]
  const defaultFrom = firstUpcoming ?? (today > rule.fromDate ? today : rule.fromDate)
  const oneShiftPerDay = rule.slotMinutes === toMinEnd(rule.endTime, rule.startTime) - toMin(rule.startTime)

  function close(which: "change" | "stop") {
    setMode("none")
    ;(which === "change" ? changeBtn : stopBtn).current?.focus()
  }

  return (
    <li className="py-3 space-y-2">
      <p className="text-sm text-gray-900">
        {t.rich("rules.line", {
          label: rule.label, days: rhythmOf({ weekdays: rule.weekdays, everyWeeks: rule.everyWeeks, monthWeeks: rule.monthWeeks ?? [] }),
          time: t("rules.time", { start: rule.startTime, end: rule.endTime }), from: fmtDay(rule.fromDate), until: fmtDay(rule.untilDate),
          strong: (chunks) => <span className="font-medium">{chunks}</span>,
        })}
        {" "}<span className="text-gray-700">{days === 0 ? t("rules.over") : t("rules.toCome", { count: days })}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <button ref={changeBtn} type="button" aria-expanded={mode === "change"} aria-controls={mode === "change" ? `${id}-change` : undefined} onClick={() => setMode(mode === "change" ? "none" : "change")} className="min-h-11 px-3 rounded-xl border border-gray-400 text-sm text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          {t.rich("rules.change", { label: rule.label, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
        </button>
        <button ref={stopBtn} type="button" aria-expanded={mode === "stop"} aria-controls={mode === "stop" ? `${id}-stop` : undefined} onClick={() => setMode(mode === "stop" ? "none" : "stop")} className="min-h-11 px-3 rounded-xl border border-gray-400 text-sm text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          {t.rich("rules.stop", { label: rule.label, hidden: (chunks) => <span className="sr-only">{chunks}</span> })}
        </button>
      </div>
      {mode === "change" && (
        <ChangeForm panelId={`${id}-change`} rule={rule} defaultFrom={defaultFrom} oneShiftPerDay={oneShiftPerDay} onCancel={() => close("change")} onDone={(updated, ruleAfter, text) => { onShiftsChanged(updated); onRuleChanged(ruleAfter, rule.id); onAnnounce(text); close("change") }} />
      )}
      {mode === "stop" && (
        <StopForm panelId={`${id}-stop`} rule={rule} defaultFrom={defaultFrom} onCancel={() => close("stop")} onDone={(removed, cancelled, ruleAfter, text) => { onShiftsStopped(removed, cancelled); onRuleChanged(ruleAfter, rule.id); onAnnounce(text); if (ruleAfter) close("stop") }} />
      )}
    </li>
  )
}

function ChangeForm({ panelId, rule, defaultFrom, oneShiftPerDay, onCancel, onDone }: {
  panelId: string; rule: AdminRecurrence; defaultFrom: string; oneShiftPerDay: boolean
  onCancel: () => void; onDone: (updated: RawShift[], rule: AdminRecurrence, text: string) => void
}) {
  const t = useTranslations("shiftRepeat")
  const id = useId()
  const [from, setFrom] = useState(defaultFrom)
  const [startTime, setStartTime] = useState(rule.startTime)
  const [endTime, setEndTime] = useState(rule.endTime)
  const [capacity, setCapacity] = useState<number | "">(rule.capacity)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tooSmall, setTooSmall] = useState<Listed[]>([])
  const [badTime, setBadTime] = useState<"start" | "end" | null>(null)
  const [badCapacity, setBadCapacity] = useState(false)

  async function submit() {
    if (saving) return
    setError(null)
    setTooSmall([])
    const wrongTime = !oneShiftPerDay ? null : !isValidClock(startTime) ? "start" : !isValidClock(endTime) ? "end" : null
    const wrongCapacity = !(Number(capacity) >= 1)
    setBadTime(wrongTime)
    setBadCapacity(wrongCapacity)
    if (wrongTime) {
      // The message goes with the field (aria-describedby), focus on the field to fix.
      setError(t(wrongTime === "start" ? "change.startNeeded" : "change.endNeeded"))
      requestAnimationFrame(() => document.getElementById(`${id}-${wrongTime}`)?.focus())
      return
    }
    if (wrongCapacity) {
      setError(t("change.oneAtLeast"))
      requestAnimationFrame(() => document.getElementById(`${id}-capacity`)?.focus())
      return
    }
    const body: Record<string, unknown> = { from }
    if (oneShiftPerDay && startTime !== rule.startTime) body.startTime = startTime
    if (oneShiftPerDay && endTime !== rule.endTime) body.endTime = endTime
    if (capacity !== rule.capacity) body.capacity = Number(capacity)
    setSaving(true)
    let res: Response
    try {
      res = await fetch(`/api/admin/shifts/recurrence/${rule.id}/change`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    } catch {
      setSaving(false)
      setError(t("offline"))
      return
    }
    setSaving(false)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : t("change.failed"))
      setTooSmall(Array.isArray(data.tooSmall) ? data.tooSmall : [])
      return
    }
    const updated = (data.shifts as (RawShift & { date: string })[]).map((s) => ({ ...s, date: s.date.split("T")[0] }))
    const n = new Set(updated.map((s) => s.date)).size
    const told = data.notified > 0 ? t("change.told", { count: data.notified }) : ""
    const newRule = { ...rule, ...(body.startTime ? { startTime } : {}), ...(body.endTime ? { endTime } : {}), ...(body.capacity ? { capacity: Number(capacity) } : {}) }
    if (body.startTime || body.endTime) newRule.slotMinutes = toMinEnd(newRule.endTime, newRule.startTime) - toMin(newRule.startTime)
    onDone(updated, newRule, t("change.done", { label: rule.label, count: n, told }))
  }

  return (
    <div id={panelId} role="group" aria-labelledby={`${id}-title`} className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-3">
      <p id={`${id}-title`} className="text-sm font-medium text-gray-900">{t("change.title", { label: rule.label })}</p>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor={`${id}-from`} className="block text-xs font-medium text-gray-700 mb-1">{t("rules.fromDate")}</label>
          <input id={`${id}-from`} type="date" min={rule.fromDate} max={rule.untilDate} value={from} onChange={(e) => setFrom(e.target.value)} className="input" />
        </div>
        {oneShiftPerDay && (
          <>
            <div>
              <label htmlFor={`${id}-start`} className="block text-xs font-medium text-gray-700 mb-1">{t("fields.start")}</label>
              <input id={`${id}-start`} type="text" inputMode="numeric" placeholder={t("fields.time")} value={startTime} aria-invalid={badTime === "start" || undefined} aria-describedby={[`${id}-time-hint`, ...(badTime === "start" ? [`${id}-error`] : [])].join(" ")} onChange={(e) => setStartTime(e.target.value)} onBlur={(e) => setStartTime(normalizeTime(e.target.value))} className="input" />
            </div>
            <div>
              <label htmlFor={`${id}-end`} className="block text-xs font-medium text-gray-700 mb-1">{t("fields.end")}</label>
              <input id={`${id}-end`} type="text" inputMode="numeric" placeholder={t("fields.time")} value={endTime} aria-invalid={badTime === "end" || undefined} aria-describedby={[`${id}-time-hint`, ...(badTime === "end" ? [`${id}-error`] : [])].join(" ")} onChange={(e) => setEndTime(e.target.value)} onBlur={(e) => setEndTime(normalizeTime(e.target.value))} className="input" />
            </div>
          </>
        )}
        <div>
          <label htmlFor={`${id}-capacity`} className="block text-xs font-medium text-gray-700 mb-1">{t("fields.places")}</label>
          <input id={`${id}-capacity`} type="number" min={1} value={capacity} aria-invalid={badCapacity || undefined} aria-describedby={badCapacity ? `${id}-error` : undefined} onChange={(e) => setCapacity(e.target.value === "" ? "" : Number(e.target.value))} className="input" />
        </div>
      </div>
      {oneShiftPerDay && <p id={`${id}-time-hint`} className="text-xs text-gray-700">{t("change.timeHint")}</p>}
      {!oneShiftPerDay && <p className="text-xs text-gray-700">{t("change.severalSlots")}</p>}
      <p className="text-xs text-gray-700">{t("change.unchanged")}</p>
      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
          <p id={`${id}-error`}>{error}</p>
          {tooSmall.length > 0 && <ul className="mt-1 list-disc pl-5">{tooSmall.map((s) => <li key={s.date + s.startTime}>{t("rules.committed", { date: fmtDay(s.date), time: s.startTime, count: s.committed })}</li>)}</ul>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={submit} aria-disabled={saving || undefined} className="min-h-11 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 aria-disabled:cursor-wait focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          {saving ? t("change.saving") : t("change.save")}
        </button>
        <button type="button" onClick={onCancel} className="min-h-11 text-gray-700 px-3 py-2 text-sm hover:text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("cancel")}</button>
      </div>
    </div>
  )
}

function StopForm({ panelId, rule, defaultFrom, onCancel, onDone }: {
  panelId: string; rule: AdminRecurrence; defaultFrom: string
  onCancel: () => void; onDone: (removed: string[], cancelled: string[], rule: AdminRecurrence | null, text: string) => void
}) {
  const t = useTranslations("shiftRepeat")
  const id = useId()
  const [from, setFrom] = useState(defaultFrom)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [withPeople, setWithPeople] = useState<Listed[]>([])
  const peopleRef = useRef<HTMLDivElement>(null)

  async function submit(confirm: boolean) {
    if (saving) return
    setError(null)
    setSaving(true)
    let res: Response
    try {
      res = await fetch(`/api/admin/shifts/recurrence/${rule.id}/stop`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from, confirm }) })
    } catch {
      setSaving(false)
      setError(t("offline"))
      return
    }
    setSaving(false)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      // 409: dates with people, listed for a second, explicit confirmation.
      if (res.status === 409 && Array.isArray(data.withPeople)) {
        setWithPeople(data.withPeople)
        // Focus the explanation and its list of dates, never the destructive button: a repeated
        // Enter must not cancel dates and email volunteers before anyone heard the list.
        requestAnimationFrame(() => peopleRef.current?.focus())
        return
      }
      setError(typeof data.error === "string" ? data.error : t("stop.failed"))
      return
    }
    const { removed, cancelled, ruleDeleted, notified } = data as { removed: string[]; cancelled: string[]; ruleDeleted: boolean; notified: number }
    const told = notified > 0 ? t("stop.told", { count: notified }) : ""
    const ruleAfter = ruleDeleted ? null : { ...rule, untilDate: new Date(Date.parse(`${from}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10) }
    onDone(removed, cancelled, ruleAfter, t("stop.done", { label: rule.label, date: fmtDay(from), removed: removed.length, cancelled: cancelled.length, told }))
  }

  return (
    <div id={panelId} role="group" aria-labelledby={`${id}-title`} className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-3">
      <p id={`${id}-title`} className="text-sm font-medium text-gray-900">{t("stop.title", { label: rule.label })}</p>
      <div className="max-w-xs">
        <label htmlFor={`${id}-from`} className="block text-xs font-medium text-gray-700 mb-1">{t("rules.fromDate")}</label>
        <input id={`${id}-from`} type="date" min={rule.fromDate} max={rule.untilDate} value={from} onChange={(e) => { setFrom(e.target.value); setWithPeople([]) }} className="input" />
      </div>
      <p className="text-xs text-gray-800">{t("stop.hint")}</p>
      {error && <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}
      {withPeople.length > 0 ? (
        <div className="space-y-2">
          <div ref={peopleRef} tabIndex={-1} aria-labelledby={`${id}-people`} role="group" className="space-y-2 rounded focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
          <p id={`${id}-people`} className="text-sm text-gray-900">
            {t("stop.withPeople", { count: withPeople.length })}
          </p>
          <ul className="list-disc pl-5 text-sm text-gray-900">
            {withPeople.map((s) => <li key={s.date + s.startTime}>{t("rules.committed", { date: fmtDay(s.date), time: s.startTime, count: s.committed })}</li>)}
          </ul>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => submit(true)} aria-disabled={saving || undefined} aria-describedby={`${id}-people`} className="min-h-11 bg-red-700 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-red-800 aria-disabled:cursor-wait focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700">
              {saving ? t("stop.stopping") : t("stop.cancelToo", { count: withPeople.length })}
            </button>
            <button type="button" onClick={onCancel} className="min-h-11 text-gray-700 px-3 py-2 text-sm hover:text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("stop.keep")}</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => submit(false)} aria-disabled={saving || undefined} className="min-h-11 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 aria-disabled:cursor-wait focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
            {saving ? t("stop.stopping") : t("stop.confirm")}
          </button>
          <button type="button" onClick={onCancel} className="min-h-11 text-gray-700 px-3 py-2 text-sm hover:text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("cancel")}</button>
        </div>
      )}
    </div>
  )
}
