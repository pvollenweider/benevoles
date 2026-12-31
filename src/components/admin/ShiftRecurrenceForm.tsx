"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { useEffect, useId, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useRequestJson } from "@/lib/use-submit"
import { matchingPoste } from "@/lib/poste-suggestions"
import PosteHint from "@/components/admin/shifts/PosteHint"
import SectorSelect from "@/components/admin/shifts/SectorSelect"
import { usePosteSector, type SectorOption } from "@/components/admin/shifts/usePosteSector"
import type { PosteSectorShift } from "@/lib/poste-sector"
import { resolveNewShiftDisplayOrder, toMin, toMinEnd } from "@/lib/gantt-utils"
import { normalizeTime } from "@/lib/shifts-admin"
import { isValidClock } from "@/lib/shift-time"
import { fmtDuration } from "@/lib/signup-recap"
import {
  generateRecurrence, HOLIDAY_CALENDARS, MONTH_WEEKS, recurrenceIssue, WEEKDAYS,
  type HolidayCalendar, type MonthWeek, type RecurrenceInput, type Weekday,
} from "@/lib/shift-recurrence"
import type { AdminShift } from "./AdminDayTimeline"
import type { AdminRecurrence } from "./shifts/types"
import { compareCodeUnits, compareNumbers } from "@/lib/sort-order"
import { shiftProblemText } from "@/lib/shift-problem-text"
import { useRhythm } from "@/components/public/useRhythm"

/** « Toute la plage » = one shift per day covering the whole time range. */
const WHOLE_RANGE = 0
const SLOT_OPTIONS = [WHOLE_RANGE, 60, 90, 120, 180, 240]
/** Dates listed in the preview before « … et N autres ». */
const PREVIEW_DATES = 8
/** The live summary waits this long after the last change, so it isn't re-read at each keystroke. */
const LIVE_SUMMARY_DELAY_MS = 500

type Field = "roleName" | "from" | "until" | "weekdays" | "monthWeeks" | "startTime" | "endTime" | "capacity"
const REQUIRED: readonly Field[] = ["roleName", "from", "until", "weekdays", "monthWeeks", "startTime", "endTime", "capacity"]

/** The three rhythms of a rule (#1920): every week, every other week, some weeks of the month. */
type Rhythm = "weekly" | "biweekly" | "monthly"
const RHYTHMS: readonly Rhythm[] = ["weekly", "biweekly", "monthly"]

/** Long weekday, never « ven. »: an abbreviation is read letter by letter by screen readers. */
const fmtDay = (iso: string) =>
  dateText(new Date(`${iso}T00:00:00Z`), "fr", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" })

type Props = {
  panelId?: string
  eventId: string
  /** First and last day of the event, "YYYY-MM-DD": the permanence stays inside. */
  eventStart: string
  eventEnd: string
  defaultHolidays: HolidayCalendar
  existingShifts: (PosteSectorShift & { displayOrder: number })[]
  onCreated: (shifts: AdminShift[], rule: AdminRecurrence) => void
  onClose: () => void
  /** Sectors (#1147): the event's active sectors once it adopted sectors, null otherwise (no select). */
  sectors?: SectorOption[] | null
}

/**
 * « Répéter un créneau » (#866, #1920): a permanence described once (days, rhythm, hours, period)
 * gives every date, public holidays and closures left out, previewed before creation. Same
 * generator as the API (src/lib/shift-recurrence.ts).
 */
export default function ShiftRecurrenceForm({ panelId, eventId, eventStart, eventEnd, defaultHolidays, existingShifts, onCreated, onClose, sectors = null }: Props) {
  const requestJson = useRequestJson()
  const t = useTranslations("shiftRepeat")
  const tFields = useTranslations("shiftFields")
  const tRhythm = useTranslations("rhythm")
  const rhythmOf = useRhythm()
  const id = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [roleName, setRoleName] = useState("")
  // Poste field (#1018): typing an existing poste (case and spaces aside) joins it, under its
  // stored spelling; the hint says its settings apply (#1002).
  const poste = matchingPoste(existingShifts, roleName)
  const sentRole = poste ?? roleName.trim()
  const hintId = `${id}-role-hint`
  // Sector first (#1147), the same rule as one shift (usePosteSector).
  const sector = usePosteSector({ sectors, existingShifts, roleName })
  const [hintQuiet, setHintQuiet] = useState(false)
  const sectorSelectRef = useRef<HTMLSelectElement>(null)
  const newPosteHint = sector.newPosteHint(true)
  const newPosteHintId = `${id}-new-poste`
  const [label, setLabel] = useState("")
  const [from, setFrom] = useState(eventStart)
  const [until, setUntil] = useState(eventEnd)
  const [weekdays, setWeekdays] = useState<Weekday[]>([])
  const [rhythm, setRhythm] = useState<Rhythm>("weekly")
  // Kept when the rhythm goes back to weekly, so a misclick does not lose it; sent only when monthly.
  const [monthWeeksChoice, setMonthWeeksChoice] = useState<MonthWeek[]>([])
  const monthly = rhythm === "monthly"
  const everyWeeks: 1 | 2 = rhythm === "biweekly" ? 2 : 1
  const monthWeeks: MonthWeek[] = monthly ? monthWeeksChoice : []
  const [startTime, setStartTime] = useState("")
  const [endTime, setEndTime] = useState("")
  const [slotChoice, setSlotChoice] = useState(WHOLE_RANGE)
  const [capacity, setCapacity] = useState<number | "">(2)
  const [holidays, setHolidays] = useState<HolidayCalendar>(defaultHolidays)
  const [closures, setClosures] = useState<string[]>([])
  const [closureDraft, setClosureDraft] = useState("")
  const [waitlistEnabled, setWaitlistEnabled] = useState(false)
  const [requiresApproval, setRequiresApproval] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [closureNote, setClosureNote] = useState("")
  const [liveSummary, setLiveSummary] = useState("")
  const closureInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { headingRef.current?.focus() }, [])

  const missing: Record<Field, boolean> = {
    roleName: !roleName.trim(),
    from: !from,
    until: !until,
    weekdays: weekdays.length === 0,
    monthWeeks: monthly && monthWeeksChoice.length === 0,
    startTime: !isValidClock(startTime),
    endTime: !isValidClock(endTime),
    capacity: !(Number(capacity) >= 1),
  }
  const missingFields = REQUIRED.filter((f) => missing[f])
  const complete = missingFields.length === 0
  const rangeMinutes = complete && startTime !== endTime ? toMinEnd(endTime, startTime) - toMin(startTime) : 0
  const slotMinutes = slotChoice === WHOLE_RANGE ? rangeMinutes : slotChoice
  const input: RecurrenceInput = { from, until, weekdays, everyWeeks, monthWeeks, startTime, endTime, slotMinutes, breakMinutes: 0, holidays, closures }
  const issue = complete ? recurrenceIssue(input, { start: eventStart, end: eventEnd }) : null
  const problem = issue ? shiftProblemText(tFields, issue.problem) : null
  const preview = complete && !problem ? generateRecurrence(input) : null
  const days = preview ? [...new Set(preview.shifts.map((s) => s.day))] : []

  function toggleWeekday(w: Weekday) {
    setWeekdays((prev) => prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w].sort(compareNumbers))
  }

  function toggleMonthWeek(m: MonthWeek) {
    // Kept in calendar order, « dernier » last, as the preview says them.
    const order = MONTH_WEEKS.map((x) => x.value)
    setMonthWeeksChoice((prev) => prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m].sort((a, b) => order.indexOf(a) - order.indexOf(b)))
  }

  function addClosure() {
    if (!closureDraft) return
    if (closures.includes(closureDraft)) {
      setClosureNote(t("closures.already", { date: fmtDay(closureDraft) }))
    } else {
      setClosures((prev) => [...prev, closureDraft].sort(compareCodeUnits))
      setClosureNote(t("closures.added", { date: fmtDay(closureDraft) }))
    }
    setClosureDraft("")
    closureInputRef.current?.focus()
  }

  function removeClosure(date: string) {
    setClosures((prev) => prev.filter((d) => d !== date))
    setClosureNote(t("closures.removed", { date: fmtDay(date) }))
    closureInputRef.current?.focus()
  }

  function switchToPosteSector() {
    // Focus moves to the select in the same task, which reads its new value and the poste's settings.
    flushSync(() => {
      sector.switchToPoste()
      setHintQuiet(true)
    })
    sectorSelectRef.current?.focus()
  }

  async function handleCreate() {
    if (saving) return
    if (sector.mismatch && complete) {
      // The poste field says where the poste is and how to fix it, once focus reaches it.
      flushSync(() => { setAttempted(true); setHintQuiet(true) })
      document.getElementById(fieldId("roleName"))?.focus()
      return
    }
    if (!complete) {
      flushSync(() => setAttempted(true))
      const first = missingFields[0]
      document.getElementById(first === "weekdays" ? `${id}-wd-1` : first === "monthWeeks" ? `${id}-mw-1` : fieldId(first))?.focus()
      return
    }
    if (issue || !preview) {
      // Not silent (#866 review): the message is an alert, and focus goes to the field to fix.
      flushSync(() => setAttempted(true))
      const target = issue?.field === "weekdays" ? `${id}-wd-1`
        : issue?.field === "monthWeeks" ? `${id}-mw-1`
        : issue?.field === "closures" ? `${id}-closure`
        : issue?.field ? fieldId(issue.field)
        : summaryId
      document.getElementById(target)?.focus()
      return
    }
    setAttempted(true)
    setSaving(true)
    setError(null)
    const outcome = await requestJson<{ rule: AdminRecurrence; shifts: (AdminShift & { date: string })[] }>(() => fetch("/api/admin/shifts/recurrence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventId, roleName: sentRole, label: label.trim() || undefined, from, until, weekdays, everyWeeks, monthWeeks,
        startTime, endTime, slotMinutes, breakMinutes: 0, capacity: Number(capacity), holidays, closures,
        waitlistEnabled, requiresApproval, displayOrder: resolveNewShiftDisplayOrder(existingShifts, sentRole, 0),
        ...(sector.send ? { sectorId: sector.sectorId } : {}),
      }),
    }), t("createFailed"))
    setSaving(false)
    if (!outcome.ok) { setError(outcome.error); return }
    onCreated(outcome.data.shifts.map((s) => ({ ...s, date: s.date.split("T")[0], registrationCount: 0 })), outcome.data.rule)
  }

  const fieldId = (f: Field) => `${id}-${f}`
  /** Missing, or the field the rule's problem is about (once « Créer » was pressed). */
  const flagged = (f: Field) => attempted && (missing[f] || issue?.field === f)
  const invalid = (f: Field) => attempted && missing[f]
  const errorIdOf = (f: Field) => `${fieldId(f)}-error`
  const fieldMessage = (f: Field) => invalid(f) ? <p id={errorIdOf(f)} className="text-xs text-red-700 mt-1">{t(`errors.${f}`)}</p> : null
  const describedBy = (f: Field, ...others: string[]) => [...others, ...(invalid(f) ? [errorIdOf(f)] : [])].join(" ") || undefined
  const fieldClass = (f: Field) => `input ${invalid(f) ? "!border-red-600" : ""}`
  const labelClass = (f: Field) => `block text-xs font-medium mb-1 ${invalid(f) ? "text-red-700" : "text-gray-600"}`
  const summaryId = `${id}-summary`
  const problemId = `${id}-problem`
  const timeHintId = `${id}-time-hint`
  const shiftCount = preview?.shifts.length ?? 0
  const skippedCount = preview?.skipped.length ?? 0
  const people = Number(capacity) || 0
  const mismatchInvalid = attempted && !!sector.mismatch
  const mismatchText = sector.message ? `${sector.message}${mismatchInvalid ? t("chooseSector") : ""}` : null
  // Where the shifts go, in the summary the create button is described by.
  const inSector = sector.shown ? sector.sectorName === null ? t("inOthers") : t("inSector", { sector: sector.sectorName }) : ""

  const summary = !complete
    ? t("fillIn")
    : problem ?? t("preview.summary", {
      days: rhythmOf({ weekdays, everyWeeks, monthWeeks }), start: startTime, end: endTime, dates: days.length, count: shiftCount, people,
      slot: slotChoice !== WHOLE_RANGE ? t("preview.slot", { duration: fmtDuration(slotChoice) }) : "",
      excluded: skippedCount > 0 ? t("preview.without", { count: skippedCount }) : "",
      sector: inSector,
    })

  // The visible summary follows each keystroke; the announced one waits for a pause.
  useEffect(() => {
    const timer = setTimeout(() => setLiveSummary(summary), LIVE_SUMMARY_DELAY_MS)
    return () => clearTimeout(timer)
  }, [summary])

  return (
    <section id={panelId} aria-labelledby={`${id}-title`} className="bg-white rounded-2xl border border-blue-200 p-5 space-y-4">
      <div>
        <h2 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="font-semibold text-gray-800 focus:outline-none">
          {t("title")}
        </h2>
        <p className="text-xs text-gray-600 mt-0.5">
          {t("intro")}
          <span aria-hidden="true">{" "}{t("required")}</span>
        </p>
      </div>

      {sector.shown && (
        <SectorSelect
          ref={sectorSelectRef} id={`${id}-sector`} sectors={sectors!} value={sector.sectorId ?? ""}
          describedBy={poste && !sector.mismatch && (hintQuiet || sector.following) ? hintId : undefined}
          // Choosing the sector it already follows says nothing new: the hint stays quiet.
          onChange={(v) => { setHintQuiet(sector.following && v === (sector.sectorId ?? "")); sector.choose(v) }}
        />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldId("roleName")} className={labelClass("roleName")}>{t("fields.poste")} <span aria-hidden="true">*</span></label>
          <input id={fieldId("roleName")} type="text" list={`${id}-roles`} value={roleName} required aria-invalid={invalid("roleName") || mismatchInvalid || undefined} aria-describedby={describedBy("roleName", ...(poste ? [hintId] : []), ...(newPosteHint ? [newPosteHintId] : []))} onChange={(e) => { setRoleName(e.target.value); sector.followPoste(e.target.value); setHintQuiet(false) }} placeholder={t("fields.posteExample")} className={`${fieldClass("roleName")} ${mismatchInvalid ? "!border-red-600" : ""}`} />
          {fieldMessage("roleName")}
          <PosteHint id={hintId} poste={poste} message={mismatchText} invalid={mismatchInvalid} quiet={hintQuiet} />
          {sector.mismatch && (
            <button type="button" onClick={switchToPosteSector} className="mt-1 text-xs font-medium text-blue-700 hover:text-blue-900 rounded-md min-h-6 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              {sector.switchLabel}
            </button>
          )}
          {newPosteHint && <p id={newPosteHintId} className="text-xs text-gray-600 mt-1">{newPosteHint}</p>}
          <datalist id={`${id}-roles`}>{sector.suggestions.map((r) => <option key={r} value={r} />)}</datalist>
        </div>
        <div>
          <label htmlFor={`${id}-label`} className="block text-xs font-medium text-gray-600 mb-1">{t("fields.label")}</label>
          <input id={`${id}-label`} type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={poste ?? (roleName || t("fields.labelExample"))} className="input" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldId("from")} className={labelClass("from")}>{t("fields.from")} <span aria-hidden="true">*</span></label>
          <input id={fieldId("from")} type="date" min={eventStart} max={eventEnd} value={from} required aria-invalid={flagged("from") || undefined} aria-describedby={describedBy("from", ...(flagged("from") && issue?.field === "from" ? [problemId] : []))} onChange={(e) => setFrom(e.target.value)} className={fieldClass("from")} />
          {fieldMessage("from")}
        </div>
        <div>
          <label htmlFor={fieldId("until")} className={labelClass("until")}>{t("fields.until")} <span aria-hidden="true">*</span></label>
          <input id={fieldId("until")} type="date" min={eventStart} max={eventEnd} value={until} required aria-invalid={flagged("until") || undefined} aria-describedby={describedBy("until", `${id}-period-hint`, ...(flagged("until") && issue?.field === "until" ? [problemId] : []))} onChange={(e) => setUntil(e.target.value)} className={fieldClass("until")} />
          {fieldMessage("until")}
          <p id={`${id}-period-hint`} className="text-[11px] text-gray-600 mt-1">{t("fields.periodHint")}</p>
        </div>
      </div>

      <fieldset aria-describedby={invalid("weekdays") ? errorIdOf("weekdays") : undefined}>
        <legend className={labelClass("weekdays")}>{t("fields.days")} <span aria-hidden="true">*</span><span className="sr-only"> {t("fields.atLeastOne")}</span></legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((w) => (
            <label key={w.value} htmlFor={`${id}-wd-${w.value}`} className="inline-flex items-center gap-2 min-h-11 px-3 rounded-xl border border-gray-300 text-sm text-gray-800 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 cursor-pointer">
              <input id={`${id}-wd-${w.value}`} type="checkbox" checked={weekdays.includes(w.value)} aria-invalid={invalid("weekdays") || undefined} aria-describedby={invalid("weekdays") ? errorIdOf("weekdays") : undefined} onChange={() => toggleWeekday(w.value)} className="h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500" />
              {tRhythm("day", { day: String(w.value) })}
            </label>
          ))}
        </div>
        {fieldMessage("weekdays")}
      </fieldset>

      <fieldset>
        <legend className="block text-xs font-medium text-gray-600 mb-1">{t("fields.rhythm")}</legend>
        <div className="flex flex-wrap gap-x-4">
          {RHYTHMS.map((r) => (
            <label key={r} htmlFor={`${id}-rhythm-${r}`} className="inline-flex items-center gap-2 min-h-11 text-sm text-gray-800">
              <input id={`${id}-rhythm-${r}`} type="radio" name={`${id}-rhythm`} checked={rhythm === r} onChange={() => setRhythm(r)} className="h-4 w-4 border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500" />
              {t(`rhythms.${r}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {monthly && (
        <fieldset aria-describedby={[`${id}-mw-hint`, ...(invalid("monthWeeks") ? [errorIdOf("monthWeeks")] : [])].join(" ")}>
          <legend className={labelClass("monthWeeks")}>{t("fields.monthWeeks")} <span aria-hidden="true">*</span><span className="sr-only"> {t("fields.atLeastOne")}</span></legend>
          <div className="flex flex-wrap gap-2">
            {MONTH_WEEKS.map((m) => (
              <label key={m.value} htmlFor={`${id}-mw-${m.value === -1 ? "last" : m.value}`} className="inline-flex items-center gap-2 min-h-11 px-3 rounded-xl border border-gray-300 text-sm text-gray-800 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 cursor-pointer">
                <input id={`${id}-mw-${m.value === -1 ? "last" : m.value}`} type="checkbox" checked={monthWeeksChoice.includes(m.value)} aria-invalid={invalid("monthWeeks") || undefined} aria-describedby={invalid("monthWeeks") ? errorIdOf("monthWeeks") : undefined} onChange={() => toggleMonthWeek(m.value)} className="h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500" />
                {t("fields.monthWeek", { position: String(m.value) })}{" "}<span className="sr-only">{t("fields.ofMonth")}</span>
              </label>
            ))}
          </div>
          <p id={`${id}-mw-hint`} className="text-[11px] text-gray-600 mt-1">{t("fields.lastHint")}</p>
          {fieldMessage("monthWeeks")}
        </fieldset>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor={fieldId("startTime")} className={labelClass("startTime")}>{t("fields.start")} <span aria-hidden="true">*</span></label>
          <input id={fieldId("startTime")} type="text" inputMode="numeric" placeholder={t("fields.time")} value={startTime} required aria-invalid={flagged("startTime") || undefined} aria-describedby={describedBy("startTime", timeHintId, ...(issue?.field === "startTime" && attempted ? [problemId] : []))} onChange={(e) => setStartTime(e.target.value)} onBlur={(e) => setStartTime(normalizeTime(e.target.value))} className={fieldClass("startTime")} />
          {fieldMessage("startTime")}
        </div>
        <div>
          <label htmlFor={fieldId("endTime")} className={labelClass("endTime")}>{t("fields.end")} <span aria-hidden="true">*</span></label>
          <input id={fieldId("endTime")} type="text" inputMode="numeric" placeholder={t("fields.time")} value={endTime} required aria-invalid={invalid("endTime") || undefined} aria-describedby={describedBy("endTime", timeHintId)} onChange={(e) => setEndTime(e.target.value)} onBlur={(e) => setEndTime(normalizeTime(e.target.value))} className={fieldClass("endTime")} />
          {fieldMessage("endTime")}
        </div>
        <p id={timeHintId} className="sm:col-span-3 -mt-2 text-[11px] text-gray-600 sm:order-last">{t("fields.timeHint")}</p>
        <div>
          <label htmlFor={`${id}-slot`} className="block text-xs font-medium text-gray-600 mb-1">{t("fields.slot")}</label>
          <select id={`${id}-slot`} value={slotChoice} onChange={(e) => setSlotChoice(Number(e.target.value))} className="input">
            {SLOT_OPTIONS.map((m) => <option key={m} value={m}>{m === WHOLE_RANGE ? t("fields.slotWhole") : t("fields.slotOf", { duration: fmtDuration(m) })}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={fieldId("capacity")} className={labelClass("capacity")}>{t("fields.places")} <span aria-hidden="true">*</span></label>
          <input id={fieldId("capacity")} type="number" min={1} required value={capacity} aria-invalid={invalid("capacity") || undefined} aria-describedby={describedBy("capacity")} onChange={(e) => setCapacity(e.target.value === "" ? "" : Number(e.target.value))} className={fieldClass("capacity")} />
          {fieldMessage("capacity")}
        </div>
        <div>
          <label htmlFor={`${id}-holidays`} className="block text-xs font-medium text-gray-600 mb-1">{t("fields.holidays")}</label>
          <select id={`${id}-holidays`} value={holidays} aria-describedby={`${id}-holidays-hint`} onChange={(e) => setHolidays(e.target.value as HolidayCalendar)} className="input">
            {HOLIDAY_CALENDARS.map((c) => <option key={c} value={c}>{t(`calendars.${c}`)}</option>)}
          </select>
          <p id={`${id}-holidays-hint`} className="text-[11px] text-gray-600 mt-1">{t("fields.holidaysHint")}</p>
        </div>
      </div>

      <div>
        <label htmlFor={`${id}-closure`} className="block text-xs font-medium text-gray-600 mb-1">{t("closures.label")}</label>
        <div className="flex flex-wrap gap-2 items-center">
          <input ref={closureInputRef} id={`${id}-closure`} aria-invalid={(attempted && issue?.field === "closures") || undefined} aria-describedby={attempted && issue?.field === "closures" ? problemId : undefined} type="date" min={from || eventStart} max={until || eventEnd} value={closureDraft} onChange={(e) => setClosureDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addClosure() } }} className="input max-w-[12rem]" />
          <button type="button" onClick={addClosure} className="min-h-11 px-3 rounded-xl border border-gray-400 text-sm text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("closures.add")}
          </button>
        </div>
        <p aria-live="polite" className="sr-only">{closureNote}</p>
        {closures.length > 0 && (
          <ul aria-label={t("closures.list")} className="mt-2 flex flex-wrap gap-2">
            {closures.map((d) => (
              <li key={d} className="inline-flex items-center gap-1 rounded-full bg-gray-100 pl-3 text-sm text-gray-800">
                {fmtDay(d)}
                <button type="button" onClick={() => removeClosure(d)} aria-label={t("closures.remove", { date: fmtDay(d) })} className="min-h-11 min-w-11 rounded-full text-gray-700 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 min-h-11">
          <input id={`${id}-waitlist`} type="checkbox" checked={waitlistEnabled} onChange={(e) => setWaitlistEnabled(e.target.checked)} className="h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500" />
          <label htmlFor={`${id}-waitlist`} className="text-xs font-medium text-gray-600 select-none">{t("fields.waitlist")}</label>
        </div>
        <div className="flex items-center gap-2 min-h-11">
          <input id={`${id}-approval`} type="checkbox" checked={requiresApproval} onChange={(e) => setRequiresApproval(e.target.checked)} className="h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500" />
          <label htmlFor={`${id}-approval`} className="text-xs font-medium text-gray-600 select-none">{t("fields.onRequest")}</label>
        </div>
      </div>

      {/* Preview: only the one-line summary is live; the lists would be re-read at each keystroke. */}
      <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-sm space-y-2">
        <p id={summaryId} tabIndex={-1} className={`focus:outline-none ${!complete ? "text-gray-600" : problem ? "text-red-700" : "font-medium text-gray-800"}`}>{summary}</p>
        <p aria-live="polite" aria-atomic="true" className="sr-only">{liveSummary}</p>
        {days.length > 0 && (
          <div>
            <p id={`${id}-created`} className="text-xs font-medium text-gray-700">{t("preview.created")}</p>
            <ul aria-labelledby={`${id}-created`} className="mt-1 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 text-gray-700">
              {days.slice(0, PREVIEW_DATES).map((d) => <li key={d}>{fmtDay(d)}</li>)}
            </ul>
            {days.length > PREVIEW_DATES && <p className="text-xs text-gray-700 mt-1">{t("preview.more", { count: days.length - PREVIEW_DATES, date: fmtDay(days[days.length - 1]) })}</p>}
          </div>
        )}
        {preview && preview.skipped.length > 0 && (
          <div>
            <p id={`${id}-skipped`} className="text-xs font-medium text-gray-700">{t("preview.excluded")}</p>
            <ul aria-labelledby={`${id}-skipped`} className="mt-1 space-y-0.5 text-gray-700">
              {preview.skipped.map((s) => <li key={s.date}>{s.holiday ? t("preview.holiday", { date: fmtDay(s.date), name: t(`holidays.${s.holiday}`) }) : t("preview.closure", { date: fmtDay(s.date) })}</li>)}
            </ul>
          </div>
        )}
      </div>

      {error && <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}
      {attempted && complete && problem && (
        <p id={problemId} role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{problem}</p>
      )}
      {attempted && !complete && (
        <p className="text-xs text-red-700">{t("missing", { fields: missingFields.map((f) => t(`nouns.${f}`)).join(", ") })}</p>
      )}
      {mismatchInvalid && <p className="text-xs text-red-700">{t("fixSector")}</p>}

      <div className="flex gap-3 flex-wrap">
        <button type="button" onClick={handleCreate} aria-disabled={saving || undefined} aria-describedby={summaryId} className="min-h-11 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 aria-disabled:cursor-wait focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          {saving ? t("creating") : shiftCount > 0 ? t("create", { count: shiftCount }) : t("createNone")}
        </button>
        <button type="button" onClick={onClose} className="min-h-11 text-gray-600 px-3 py-2 text-sm hover:text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          {t("cancel")}
        </button>
      </div>
    </section>
  )
}
