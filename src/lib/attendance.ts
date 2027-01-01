// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Lightweight check-in (#399): who came. A « Présent » mark per registration, an « Absent » one
 * when an organizer recorded that the person did not come, a « Parti avant la fin » one when the
 * person came and left before the end (#1141), and an attendance export. A person who left before
 * the end stays « Présent » in the export (they did come) and keeps their arrival time; only the
 * departure gets its own column. Nothing else: no terminals, badges or access control.
 */

import { csvDocument } from "./data-export"
import { attendanceStateOf } from "./attendance-state"
import { attendanceTexts } from "./attendance-export-answer"
import type { EventKind } from "./event-kind"

export type AttendanceRow = {
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  roleName: string
  label: string
  /** "YYYY-MM-DD" */
  date: string
  startTime: string
  endTime: string
  checkedInAt: Date | null
  /** "absent" or "left_early" when recorded (#1141); null or missing otherwise. */
  attendanceStatus?: string | null
  /** A place held outside volunteering (#1929). */
  outsideVolunteering: boolean
}

export type AttendanceTotals = { registered: number; present: number; absent: number; leftEarly: number }

export function attendanceTotals(rows: { checkedInAt: Date | string | null; attendanceStatus?: string | null }[]): AttendanceTotals {
  const states = rows.map(attendanceStateOf)
  return {
    registered: rows.length,
    present: states.filter((s) => s === "present").length,
    absent: states.filter((s) => s === "absent").length,
    leftEarly: states.filter((s) => s === "left_early").length,
  }
}

/** « 12 présents sur 20 », or « 12 présents sur 20, 2 absents, 1 parti avant la fin », for the page header. */
export function attendanceSummary(t: AttendanceTotals): string {
  if (t.registered === 0) return "Aucun inscrit."
  let line = `${t.present} présent${t.present > 1 ? "s" : ""} sur ${t.registered}`
  if (t.absent > 0) line += `, ${t.absent} absent${t.absent > 1 ? "s" : ""}`
  if (t.leftEarly > 0) line += `, ${t.leftEarly} parti${t.leftEarly > 1 ? "s" : ""} avant la fin`
  return line
}

// One line per registration: line breaks in a value (a comment, an answer) become spaces.
const oneLine = (v: string | null | undefined) => (v ?? "").replace(/\r?\n/g, " ")

/** Time of the check-in in the organization's time zone, "HH:MM", for the export. */
export function formatCheckIn(d: Date | null, timeZone: string): string {
  if (!d) return ""
  // Assembled from parts: locale output varies (separators, non-breaking spaces) across runtimes.
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  return `${get("day")}.${get("month")}.${get("year")} ${get("hour")}:${get("minute")}`
}

const COLUMNS = ["firstName", "lastName", "email", "phone", "poste", "shift", "date", "start", "end", "present", "checkedInAt", "absent", "leftEarly"] as const

/**
 * The attendance sheet as CSV: semicolon-separated (what Excel expects in French locales), with
 * a BOM so accents open correctly. One line per registration, present ones marked. « Présent »
 * keeps its values (oui / non) and its place, so existing spreadsheets still read it; a recorded
 * absence (#1141) has its own column, « Absence notée », right after « Pointé le », then « Parti
 * avant la fin » (oui, or empty). Someone who came and left before the end stays « oui » in
 * « Présent » and keeps their arrival in « Pointé le »: they did come. « Hors bénévolat » (#1929)
 * comes last, after the custom questions, so every earlier column keeps its position.
 */
export function attendanceCsv(rows: (AttendanceRow & { answers?: string[] })[], timeZone: string, kind: EventKind, questionLabels: string[] = []): string {
  const say = attendanceTexts(kind)
  // One column per custom question of the event (#483), after the fixed ones.
  const header = [...COLUMNS.map((c) => say(c)), ...questionLabels, say("outside")]
  const lines = rows.map((r) => [
    r.firstName, r.lastName, r.email, r.phone, r.roleName, r.label !== r.roleName ? r.label : "", r.date, r.startTime, r.endTime,
    say(r.checkedInAt ? "yes" : "no"), formatCheckIn(r.checkedInAt, timeZone), attendanceStateOf(r) === "absent" ? say("yes") : "",
    attendanceStateOf(r) === "left_early" ? say("yes") : "",
    ...questionLabels.map((_, i) => r.answers?.[i] ?? ""),
    r.outsideVolunteering ? say("yes") : "",
  ].map(oneLine))
  // The shared serializer escapes and neutralises formulas (#567), question labels included.
  return csvDocument(header.map(oneLine), lines)
}
