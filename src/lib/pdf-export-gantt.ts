// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Pure HTML-fragment builder for the admin PDF export's per-day Gantt + recap tables
 * (src/app/api/admin/events/[id]/export/pdf/route.ts). Split out into its own module, with no
 * Next.js or auth imports, so it can be unit-tested directly — importing the route file itself
 * pulls in next-auth (via requireOrgSession), which fails to resolve in vitest's plain node
 * environment.
 */
import { clockText } from "@/i18n/clock"
import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { clockTime, ganttColumnWidths, normalizeName, toMin, toMinEnd } from "@/lib/gantt-utils"
import { dayAxis, dayBands, shouldSplitDay } from "@/lib/day-sheet-bands"
import { staffingStateTexts } from "@/lib/staffing-answer"
import { placesInWords } from "@/lib/staffing-text"
import { groupedRoleOrder, groupRolesBySector, type SectorGroup, type SectorLike } from "@/lib/sectors"
import type { EventKind } from "@/lib/event-kind"
import { sectorTexts } from "@/lib/sectors-answer"
import { exportTexts } from "@/lib/event-export-answer"

// Re-exported for the printable sheets, which import it from here (#923); the implementation now
// lives in gantt-utils so day-sheet-bands can use it without a circular import.
export { ganttColumnWidths } from "@/lib/gantt-utils"

export type VolData       = { firstName: string; lastName: string; email: string | null; phone: string | null }
export type RegData       = { volunteer: VolData; comment: string | null; source: string }
export type WaitlistEntry = { volunteer: VolData; status: string; position: number | null }
export type ShiftRow = {
  id: string; roleName: string; label: string; date: Date
  startTime: string; endTime: string; capacity: number; status: string
  displayOrder: number
  registrations: RegData[]
  waitlistEntries: WaitlistEntry[]
}
export type ShowEntry = { name: string; date: string; startTime: string; endTime: string }

/**
 * Grouping by sector (#1147), for an event that adopted sectors: the sectors and each poste's
 * sector (read over the whole event). Absent: the tables are exactly as before.
 */
/** The words every kind of event shares. */
const usual = exportTexts("benevolat")

export type PdfSectors = { sectors: SectorLike[]; sectorOf: Record<string, string | null> }

// `mins` is minutes since the export's day-relative start and can exceed 1440 — both a raw slot
// position on the axis when the day's shifts run past midnight, and a shift's own endTime read as
// "HH:MM" when it's stored with an hour above 23 (e.g. "26:00" for 2am the next morning, the same
// overnight convention `fmt()` in gantt-utils.ts already reads modulo 24 — see its own comment).
// Without the wrap here, the axis header and the recap table's Début/Fin columns printed the raw
// hour past 24 ("24h", "25h", "26h") instead of wrapping back to "00h", "01h", "02h".
function fmtSlot(mins: number) {
  const h = Math.floor(mins / 60) % 24
  const m = mins % 60
  return clockText(h, m)
}

function fmtDate(d: Date) {
  return dateText(d, currentLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" })
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

/**
 * Returns {gantt, recap} HTML fragments for one day. The full export keeps the dense-day rule on
 * (the default); the printable sheets pass `dense: false` to keep their own single, narrow
 * timeline (the per-role sheet, when it prints one), which is built from their own shifts only.
 */
export function buildDayParts(
  date: Date,
  shifts: ShiftRow[],
  shows: ShowEntry[],
  showWaitlist: boolean,
  bySector: PdfSectors | undefined,
  eventKind: EventKind,
  options: { dense?: boolean } = {},
): { gantt: string; recap: string } {
  const say = exportTexts(eventKind)
  // toMinEnd (not a raw toMin) for every end time: an overnight shift's end (e.g. "02:00") is a
  // small raw minute value with no +1440 rollover, which used to drag dayStart toward 0 and
  // dayEnd toward the end of the day — reproducing a full 00:00–24:00 range whenever an
  // overnight shift landed on the exported day, instead of the intended day.startTime-day.endTime
  // bound (#221).
  const allMins = [
    ...shifts.flatMap((s) => [toMin(s.startTime), toMinEnd(s.endTime, s.startTime)]),
    ...shows.flatMap((s) => [toMin(s.startTime), toMinEnd(s.endTime, s.startTime)]),
  ]
  const STEP = 15
  const dayStart = Math.floor(Math.min(...allMins) / STEP) * STEP
  const dayEnd   = Math.ceil(Math.max(...allMins)  / STEP) * STEP

  const slots: number[] = []
  for (let t = dayStart; t < dayEnd; t += STEP) slots.push(t)

  // Role order must follow "Réordonner les postes" (Shift.displayOrder, set uniformly per role —
  // see reorder-roles/route.ts), not first chronological appearance: the shifts array here is
  // sorted primarily by date/startTime (see the Prisma query in route.ts), so building roleOrder
  // by first-appearance-in-that-array silently ignored the admin's chosen order whenever a
  // later-listed role's shift happened to start earlier in the day (#222). Falls back to first
  // appearance for roles that were never reordered (displayOrder defaults to 0 for all of them).
  const roleFirstIndex = new Map<string, number>()
  const roleMinOrder = new Map<string, number>()
  shifts.forEach((s, i) => {
    if (!roleFirstIndex.has(s.roleName)) roleFirstIndex.set(s.roleName, i)
    roleMinOrder.set(s.roleName, Math.min(roleMinOrder.get(s.roleName) ?? Infinity, s.displayOrder ?? 0))
  })
  const posteOrder = [...roleFirstIndex.keys()].sort((a, b) => {
    const d = (roleMinOrder.get(a) ?? 0) - (roleMinOrder.get(b) ?? 0)
    return d !== 0 ? d : roleFirstIndex.get(a)! - roleFirstIndex.get(b)!
  })
  // By sector (#1147): sector by sector in their order, « Autres postes » last, postes in their order.
  const sectorGroups: SectorGroup[] | null = bySector ? groupRolesBySector(posteOrder, (r) => bySector.sectorOf[r], bySector.sectors) : null
  const roleOrder = sectorGroups ? groupedRoleOrder(sectorGroups) : posteOrder
  const sorted = [...shifts].sort((a, b) => {
    const ri = roleOrder.indexOf(a.roleName) - roleOrder.indexOf(b.roleName)
    return ri !== 0 ? ri : a.startTime.localeCompare(b.startTime)
  })

  // The "Libellé" column only carries information when at least one shift that day has a label
  // distinct from its role name (e.g. "Bar" role, "Bar — service" label). Most days have none —
  // rendering the column anyway printed a header with an entirely empty column under it, in both
  // tables.
  const hasAnyLabel = shifts.some((s) => s.label !== s.roleName)

  // Smart name: first name only if unique across the day, else "Prénom N."
  const uniqueVols = new Map<string, VolData>()
  for (const s of shifts) for (const reg of s.registrations) {
    const key = reg.volunteer.email ?? ""
    if (!uniqueVols.has(key)) uniqueVols.set(key, reg.volunteer)
  }
  const firstNameCount = new Map<string, number>()
  for (const v of uniqueVols.values()) {
    const first = normalizeName(v.firstName)
    firstNameCount.set(first, (firstNameCount.get(first) ?? 0) + 1)
  }
  const smartName = (v: VolData) => {
    const first = normalizeName(v.firstName)
    const last = normalizeName(v.lastName)
    return (firstNameCount.get(first) ?? 0) > 1 ? `${first} ${last.charAt(0).toUpperCase()}.` : first
  }
  const smartVolsList = (regs: RegData[]): string =>
    [...regs]
      .sort((a, b) => normalizeName(a.volunteer.firstName).localeCompare(normalizeName(b.volunteer.firstName), "fr"))
      .map((r) => esc(smartName(r.volunteer)))
      .join("<br>") || "—"

  // ── Gantt ──────────────────────────────────────────────────────────────────

  type GroupEntry = { roleName: string; label: string; shifts: ShiftRow[] }
  const groups: GroupEntry[] = []
  const groupMap = new Map<string, GroupEntry>()
  for (const shift of sorted) {
    const key = `${shift.roleName}\0${shift.label}`
    if (!groupMap.has(key)) {
      const g: GroupEntry = { roleName: shift.roleName, label: shift.label, shifts: [] }
      groups.push(g)
      groupMap.set(key, g)
    }
    groupMap.get(key)!.shifts.push(shift)
  }

  // ── Dense day (#1431): overview strip and 6-hour bands ────────────────────
  //
  // The printable day sheet and this export share the same rule and band geometry
  // (day-sheet-bands.ts). A dense day keeps the day heading, but its single timeline becomes a
  // compact overview (one cell per shift, « inscrits/places ») followed by one timeline per
  // 6-hour band, wide enough for the names. Its recap table is left out: the bands already carry
  // every name and count. Non-dense days take the exact path below, unchanged.
  if (options.dense !== false && shouldSplitDay(shifts)) {
    // Shows extend the axis as they do on a non-dense day, so a show after the last shift still
    // appears in the overview and in its band.
    const axis = dayAxis([...shifts, ...shows])
    const step = axis.step
    const bandCount = (startMin: number, endMin: number) => Math.max(1, Math.round((endMin - startMin) / step))
    const fmtBound = (mins: number) => {
      const h = Math.floor(mins / 60)
      const m = mins % 60
      return clockText(h, m, { bound: true })
    }
    const bandCaption = (day: string, band: { startMin: number; endMin: number; nextDay: boolean }) =>
      band.nextDay
        ? say("bandNextDay", { day, start: fmtBound(band.startMin - 1440), end: fmtBound(band.endMin - 1440) })
        : say("band", { day, start: fmtBound(band.startMin), end: fmtBound(band.endMin) })
    const fillState = (s: ShiftRow) =>
      s.registrations.length === 0 ? "empty" : s.registrations.length < s.capacity ? "free" : "complete"
    const timeSpan = (s: ShiftRow) =>
      `<span class="sr-only">${say("hours", { start: esc(clockTime(s.startTime)), end: esc(clockTime(s.endTime)) })}</span>`
    const overviewCell = (s: ShiftRow) => {
      const filled = s.registrations.length
      return `<span class="sr-only">${say("cell", { start: esc(clockTime(s.startTime)), end: esc(clockTime(s.endTime)), places: placesInWords(staffingStateTexts, filled, s.capacity) })}</span><strong class="mono" aria-hidden="true">${filled}/<wbr>${s.capacity}</strong>`
    }
    const bandCell = (s: ShiftRow) => {
      const filled = s.registrations.length
      if (filled === 0) return `${timeSpan(s)}<span aria-hidden="true">—</span><span class="sr-only">${say("nobody")}</span>`
      const names = smartVolsList(s.registrations)
      // A partial shift carries its count after the names, on its own line: the dense note says
      // the counts are in the timeline, and the overview alone is not printed with the names.
      if (filled >= s.capacity) return timeSpan(s) + names
      return `${timeSpan(s)}${names}<br><span class="fill-count" aria-hidden="true">${filled}/<wbr>${s.capacity}</span><span class="sr-only">, ${placesInWords(staffingStateTexts, filled, s.capacity)}</span>`
    }

    const tableFor = (startMin: number, endMin: number, tableShifts: ShiftRow[], caption: string, cellOf: (s: ShiftRow) => string, kind: "overview" | "band"): string => {
      const count = bandCount(startMin, endMin)
      const occupied = showSlotsFor(startMin, endMin)
      // Groups are rebuilt from the shifts actually in this slice: a band omits a poste that has
      // no shift in it, and only shows the labels it needs.
      const tableSorted = [...tableShifts].sort((a, b) => {
        const ri = roleOrder.indexOf(a.roleName) - roleOrder.indexOf(b.roleName)
        return ri !== 0 ? ri : a.startTime.localeCompare(b.startTime)
      })
      const tableGroups: GroupEntry[] = []
      const tableGroupMap = new Map<string, GroupEntry>()
      for (const shift of tableSorted) {
        const key = `${shift.roleName}\0${shift.label}`
        if (!tableGroupMap.has(key)) {
          const g: GroupEntry = { roleName: shift.roleName, label: shift.label, shifts: [] }
          tableGroups.push(g)
          tableGroupMap.set(key, g)
        }
        tableGroupMap.get(key)!.shifts.push(shift)
      }

      const emptyCell = (slot: number) => {
        const mins = startMin + slot * step
        const cls = ["empty-cell", mins % 60 === 0 ? "hour-mark" : "", occupied.has(slot) ? "show-active" : ""].filter(Boolean).join(" ")
        return `<td class="${cls}"></td>`
      }

      const roleRows = new Map<string, string>()
      let gi = 0
      while (gi < tableGroups.length) {
        const role = tableGroups[gi].roleName
        let roleEnd = gi + 1
        while (roleEnd < tableGroups.length && tableGroups[roleEnd].roleName === role) roleEnd++
        const roleSpan = roleEnd - gi
        for (let m = gi; m < roleEnd; m++) {
          const group = tableGroups[m]
          let row = `<tr class="${m === roleEnd - 1 ? "role-last" : ""}">`
          if (m === gi) {
            row += `<th scope="row" class="role-cell"${roleSpan > 1 ? ` rowspan="${roleSpan}"` : ""}>${esc(role)}</th>`
          }
          if (hasAnyLabel) {
            row += group.label !== role
              ? `<th scope="row" class="label-cell">${esc(group.label)}</th>`
              : `<td class="label-cell"></td>`
          }
          let slot = 0
          const sortedShifts = [...group.shifts].sort((a, b) => toMin(a.startTime) - toMin(b.startTime))
          for (const sh of sortedShifts) {
            const rawStart = Math.round((toMin(sh.startTime) - startMin) / step)
            const rawEnd = Math.round((toMinEnd(sh.endTime, sh.startTime) - startMin) / step)
            if (rawEnd <= 0 || rawStart >= count) continue
            const startSlot = Math.max(0, rawStart)
            const endSlot = Math.min(count, Math.max(startSlot + 1, rawEnd))
            if (endSlot <= slot) continue
            while (slot < startSlot) { row += emptyCell(slot); slot++ }
            const colspan = endSlot - startSlot
            row += `<td class="shift-cell" data-fill="${fillState(sh)}"${colspan > 1 ? ` colspan="${colspan}"` : ""}>${cellOf(sh)}</td>`
            slot = endSlot
          }
          while (slot < count) { row += emptyCell(slot); slot++ }
          roleRows.set(role, (roleRows.get(role) ?? "") + row + "</tr>")
        }
        gi = roleEnd
      }

      let showRow = ""
      const spans = showSpansFor(startMin, endMin)
      if (spans.length > 0) {
        showRow = `<tr class="show-row"><th scope="row" class="show-label-cell"${hasAnyLabel ? ` colspan="2"` : ""}>${say("shows")}</th>`
        let s = 0
        while (s < count) {
          const span = spans.find((sp) => sp.start === s)
          if (span) {
            const colspan = span.end - span.start
            const label = `<span aria-hidden="true">🎪</span> ${esc(span.show.name)}`
            showRow += colspan > 1
              ? `<td class="show-band-cell" colspan="${colspan}">${label}</td>`
              : `<td class="show-band-cell">${label}</td>`
            s = span.end
          } else {
            showRow += `<td class="show-empty-cell${(startMin + s * step) % 60 === 0 ? " hour-mark" : ""}"></td>`
            s++
          }
        }
        showRow += `</tr>`
      }

      const present = new Set(tableGroups.map((g) => g.roleName))
      const columns = 1 + (hasAnyLabel ? 1 : 0) + count
      const body = sectorGroups
        ? sectorGroups.map((g) => {
            const roles = g.roles.filter((r) => present.has(r))
            if (roles.length === 0) return ""
            return `<tbody class="sector-group">${sectorHeaderRow(g, columns, eventKind)}${roles.map((r) => roleRows.get(r) ?? "").join("")}</tbody>`
          }).join("") + (showRow ? `<tbody>${showRow}</tbody>` : "")
        : `<tbody>${roleOrder.filter((r) => present.has(r)).map((r) => roleRows.get(r) ?? "").join("")}${showRow}</tbody>`

      const slotHeaders = Array.from({ length: count }, (_, i) => {
        const mins = startMin + i * step
        const onHour = mins % 60 === 0
        return `<th scope="col" class="slot-th${onHour ? " hour-th" : ""}">${onHour ? fmtSlot(mins) : `<span class="sr-only">${fmtSlot(mins)}</span>`}</th>`
      }).join("")
      const widths = ganttColumnWidths(count, hasAnyLabel)
      const colgroup = `<colgroup><col style="width:${widths.role}%">${widths.label !== null ? `<col style="width:${widths.label}%">` : ""}<col span="${count}" style="width:${widths.slot}%"></colgroup>`
      const tableClass = kind === "overview" ? "dense-overview" : "dense-band"
      return `
    <table class="gantt-table ${tableClass}">
      <caption class="dense-caption">${esc(caption)}</caption>
      ${colgroup}
      <thead>
        <tr>
          <th scope="col" class="th-role">${say("columns.poste")}</th>
          ${hasAnyLabel ? `<th scope="col" class="th-label">${say("columns.label")}</th>` : ""}
          ${slotHeaders}
        </tr>
      </thead>
      ${body}
    </table>`
    }

    // Shows overlapping a slice, clipped to it, once per table (the show row of the Gantt).
    function showSpansFor(startMin: number, endMin: number) {
      const count = bandCount(startMin, endMin)
      return shows
        .map((show) => {
          const start = Math.max(0, Math.round((toMin(show.startTime) - startMin) / step))
          const end = Math.min(count, Math.max(start + 1, Math.round((toMinEnd(show.endTime, show.startTime) - startMin) / step)))
          return { start, end, show }
        })
        .filter((sp) => sp.end > sp.start)
    }
    function showSlotsFor(startMin: number, endMin: number): Set<number> {
      const slots = new Set<number>()
      for (const span of showSpansFor(startMin, endMin)) for (let s = span.start; s < span.end; s++) slots.add(s)
      return slots
    }

    const overview = tableFor(axis.startMin, axis.endMin, shifts, say("overview", { day: fmtDate(date) }), overviewCell, "overview")
    const bands = dayBands([...shifts, ...shows]).map((band) => {
      const inBand = shifts.filter((s) => {
        const start = toMin(s.startTime)
        const end = toMinEnd(s.endTime, s.startTime)
        return start < band.endMin && end > band.startMin
      })
      return tableFor(band.startMin, band.endMin, inBand, bandCaption(fmtDate(date), band), bandCell, "band")
    }).join("")

    const denseDayLabel = `<h3 class="day-sub-title">${fmtDate(date)}</h3>`
    return {
      gantt: `<div class="day-block dense-day">${denseDayLabel}${overview}${bands}</div>`,
      recap: `<div class="day-block dense-recap">${denseDayLabel}<p class="dense-note">${say("denseDay")}</p></div>`,
    }
  }

  const showSlots = new Set<number>()
  for (const show of shows) {
    const s0 = Math.round((toMin(show.startTime) - dayStart) / STEP)
    const s1 = Math.min(Math.round((toMinEnd(show.endTime, show.startTime) - dayStart) / STEP), slots.length)
    for (let s = Math.max(0, s0); s < s1; s++) showSlots.add(s)
  }

  // Each poste's rows, assembled below in one body, or one body per sector.
  const roleRows = new Map<string, string>()
  let gi = 0
  while (gi < groups.length) {
    const role = groups[gi].roleName
    let roleEnd = gi + 1
    while (roleEnd < groups.length && groups[roleEnd].roleName === role) roleEnd++
    const roleSpan = roleEnd - gi

    for (let m = gi; m < roleEnd; m++) {
      const group       = groups[m]
      const isLastInRole = m === roleEnd - 1

      let row = `<tr class="${isLastInRole ? "role-last" : ""}">`

      if (m === gi) {
        // A poste with several labels heads all its rows with one row header; the label is a
        // second row header below it, never a cell with no heading role.
        row += `<th scope="row" class="role-cell"${roleSpan > 1 ? ` rowspan="${roleSpan}"` : ""}>${esc(role)}</th>`
      }

      if (hasAnyLabel) {
        row += group.label !== role
          ? `<th scope="row" class="label-cell">${esc(group.label)}</th>`
          : `<td class="label-cell"></td>`
      }

      let s = 0
      const sortedShifts = [...group.shifts].sort((a, b) => toMin(a.startTime) - toMin(b.startTime))
      for (const sh of sortedShifts) {
        const startSlot = Math.round((toMin(sh.startTime) - dayStart) / STEP)
        const endSlot   = Math.min(slots.length, Math.max(startSlot + 1, Math.round((toMinEnd(sh.endTime, sh.startTime) - dayStart) / STEP)))
        if (startSlot < s) continue
        while (s < startSlot) {
          const cls = ["empty-cell", slots[s] % 60 === 0 ? "hour-mark" : "", showSlots.has(s) ? "show-active" : ""].filter(Boolean).join(" ")
          row += `<td class="${cls}"></td>`; s++
        }
        const colspan = endSlot - startSlot
        // The time survives the colspan for screen readers (column headers only cover the first slot).
        const vols    = `<span class="sr-only">${say("hoursBefore", { start: esc(clockTime(sh.startTime)), end: esc(clockTime(sh.endTime)) })} </span>${smartVolsList(sh.registrations)}`
        row += colspan > 1
          ? `<td class="shift-cell" colspan="${colspan}">${vols}</td>`
          : `<td class="shift-cell">${vols}</td>`
        s = endSlot
      }
      while (s < slots.length) {
        const cls = ["empty-cell", slots[s] % 60 === 0 ? "hour-mark" : "", showSlots.has(s) ? "show-active" : ""].filter(Boolean).join(" ")
        row += `<td class="${cls}"></td>`; s++
      }

      row += "</tr>"
      roleRows.set(role, (roleRows.get(role) ?? "") + row)
    }

    gi = roleEnd
  }

  let showRow = ""
  if (shows.length > 0) {
    showRow = `<tr class="show-row"><th scope="row" class="show-label-cell"${hasAnyLabel ? ` colspan="2"` : ""}>${say("shows")}</th>`
    let s = 0
    while (s < slots.length) {
      const show = shows.find((sh) => Math.round((toMin(sh.startTime) - dayStart) / STEP) === s)
      if (show) {
        const endSlot = Math.min(Math.round((toMinEnd(show.endTime, show.startTime) - dayStart) / STEP), slots.length)
        const colspan = endSlot - s
        const label   = `<span aria-hidden="true">🎪</span> ${esc(show.name)}`
        showRow += colspan > 1
          ? `<td class="show-band-cell" colspan="${colspan}">${label}</td>`
          : `<td class="show-band-cell">${label}</td>`
        s = endSlot
      } else {
        showRow += `<td class="show-empty-cell${slots[s] % 60 === 0 ? " hour-mark" : ""}"></td>`
        s++
      }
    }
    showRow += `</tr>`
  }

  const ganttColumns = 1 + (hasAnyLabel ? 1 : 0) + slots.length
  const ganttBody = sectorGroups
    ? sectorGroups.map((g) => `<tbody class="sector-group">${sectorHeaderRow(g, ganttColumns, eventKind)}${g.roles.map((r) => roleRows.get(r) ?? "").join("")}</tbody>`).join("")
      + (showRow ? `<tbody>${showRow}</tbody>` : "")
    : `<tbody>${roleOrder.map((r) => roleRows.get(r) ?? "").join("")}${showRow}</tbody>`

  const slotHeaders = slots.map((s) => `<th scope="col" class="slot-th${s % 60 === 0 ? " hour-th" : ""}">${s % 60 === 0 ? fmtSlot(s) : `<span class="sr-only">${fmtSlot(s)}</span>`}</th>`).join("")

  const widths = ganttColumnWidths(slots.length, hasAnyLabel)
  const colgroup = `<colgroup><col style="width:${widths.role}%">${widths.label !== null ? `<col style="width:${widths.label}%">` : ""}${slots.length ? `<col span="${slots.length}" style="width:${widths.slot}%">` : ""}</colgroup>`

  const ganttHtml = `
    <table class="gantt-table">
      <caption class="sr-only">${say("timeline", { day: fmtDate(date) })}</caption>
      ${colgroup}
      <thead>
        <tr>
          <th scope="col" class="th-role">${say("columns.poste")}</th>
          ${hasAnyLabel ? `<th scope="col" class="th-label">${say("columns.label")}</th>` : ""}
          ${slotHeaders}
        </tr>
      </thead>
      ${ganttBody}
    </table>`

  // ── Recap ──────────────────────────────────────────────────────────────────

  const recapByRole = new Map<string, string>()
  sorted.forEach((shift, i) => {
    const vols        = smartVolsList(shift.registrations)
    const lbl         = shift.label !== shift.roleName ? shift.label : ""
    const isFirstRole = i === 0 || sorted[i - 1].roleName !== shift.roleName
    const isLastRole  = i === sorted.length - 1 || sorted[i + 1].roleName !== shift.roleName
    const cls = [
      isFirstRole && i > 0 ? "role-start" : "",
      isLastRole            ? "role-end"   : "",
    ].filter(Boolean).join(" ")
    const waitlist = (shift.waitlistEntries ?? [])
      .sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
    const waitlistCell = showWaitlist
      ? `<td class="waitlist-cell">${waitlist.length > 0
          ? waitlist.map((e, idx) =>
              `${idx + 1}. ${esc(e.volunteer.firstName)} ${esc(e.volunteer.lastName.charAt(0))}.${e.status === "offered" ? " ✓" : ""}`
            ).join("<br>")
          : ""}</td>`
      : ""
    recapByRole.set(shift.roleName, (recapByRole.get(shift.roleName) ?? "") + `<tr${cls ? ` class="${cls}"` : ""}>
      <td>${esc(shift.roleName)}</td>
      ${hasAnyLabel ? `<td>${esc(lbl)}</td>` : ""}
      <td class="center">${fmtSlot(toMin(shift.startTime))}</td>
      <td class="center">${fmtSlot(toMin(shift.endTime))}</td>
      <td class="center">${shift.capacity}</td>
      <td class="center">${shift.registrations.length}</td>
      <td>${vols}</td>
      ${waitlistCell}
    </tr>`)
  })
  const recapColumns = 6 + (hasAnyLabel ? 1 : 0) + (showWaitlist ? 1 : 0)
  const recapBody = sectorGroups
    ? sectorGroups.map((g) => `<tbody class="sector-group">${sectorHeaderRow(g, recapColumns, eventKind)}${g.roles.map((r) => recapByRole.get(r) ?? "").join("")}</tbody>`).join("")
    : `<tbody>${roleOrder.map((r) => recapByRole.get(r) ?? "").join("")}</tbody>`

  const waitlistHeader = showWaitlist ? `<th scope="col" class="waitlist-th">${say("columns.waitlist")}</th>` : ""
  const recapHtml = `
    <table class="recap-table">
      <thead>
        <tr>
          <th scope="col">${say("columns.poste")}</th>${hasAnyLabel ? `<th scope="col">${say("columns.label")}</th>` : ""}<th scope="col" class="center">${say("columns.start")}</th><th scope="col" class="center">${say("columns.end")}</th>
          <th scope="col" class="center">${say("columns.places")}</th><th scope="col" class="center">${say("columns.filled")}</th><th scope="col">${say("columns.volunteers")}</th>
          ${waitlistHeader}
        </tr>
      </thead>
      ${recapBody}
    </table>`

  const dayLabel = `<h3 class="day-sub-title">${fmtDate(date)}</h3>`

  return {
    gantt: `<div class="day-block">${dayLabel}${ganttHtml}</div>`,
    recap: `<div class="day-block">${dayLabel}${recapHtml}</div>`,
  }
}

/** The first row of a sector's body (#1147): its name across every column, heading the group. */
function sectorHeaderRow(g: SectorGroup, columns: number, kind: EventKind): string {
  const name = g.name === null ? esc(sectorTexts(kind)("others")) : usual("sector", { name: esc(g.name) })
  return `<tr class="sector-row"><th scope="rowgroup" colspan="${columns}" class="sector-cell">${name}</th></tr>`
}

/**
 * Registrations whose people go in the export's contact list: exactly those the planning shows,
 * the confirmed and, when it is printed, the waitlist. Never a pending request (#484): it may be
 * refused, and it appears on no shift of the planning.
 */
export function directoryRegistrations<R extends { status: string }>(registrations: R[], withWaitlist: boolean): R[] {
  return registrations.filter((r) => r.status === "active" || (withWaitlist && (r.status === "waiting" || r.status === "offered")))
}
