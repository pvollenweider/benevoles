// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { NextResponse } from "next/server"
import { notFoundResponse } from "@/lib/api-error"
import { requireOrgSession } from "@/lib/auth-guard"
import { buildDayParts, type PdfSectors, type VolData, type ShiftRow, type ShowEntry, directoryRegistrations } from "@/lib/pdf-export-gantt"
import { roleSectorOf } from "@/lib/role-settings"
import { sectorsAdopted } from "@/lib/sectors"
import { contactPhone } from "@/lib/contact-phone"
import { orgTimeZone } from "@/lib/time-zone"
import { LIVE_STATUSES } from "@/lib/registration-capacity"
import { sectorFilterOfRequest } from "@/lib/sector-filter-data"
import { sectorFilterCaption } from "@/lib/sector-filter"
import { PRINT_BUTTON_SCRIPT_TAG } from "@/lib/inline-scripts"
import { staffingStateTexts } from "@/lib/staffing-answer"
import { placesInWords } from "@/lib/staffing-text"
import { sectorTexts } from "@/lib/sectors-answer"
import { exportTexts } from "@/lib/event-export-answer"
import { eventKindOf } from "@/lib/event-kind"

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

/**
 * GET /api/admin/events/[id]/export/pdf: the full export (planning, recap, volunteers).
 * `?secteur=` (#1170) keeps the postes of one sector, read now, and says so under the title.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireOrgSession()
  if (guard instanceof NextResponse) return guard
  const { db } = guard

  const { id } = await params
  const sector = await sectorFilterOfRequest(db, id, req)
  if (!sector) return notFoundResponse()

  const event = await db.event.findFirst({
    where: { id },
    include: {
      organization: { select: { timeZone: true } },
      sectors: { select: { id: true, name: true, displayOrder: true, archivedAt: true } },
      shifts: {
        where: { status: { not: "cancelled" }, ...sector.shiftWhere },
        include: {
          registrations: {
            where: { status: { in: [...LIVE_STATUSES] } },
            include: { volunteer: true },
          },
        },
        orderBy: [{ date: "asc" }, { startTime: "asc" }, { displayOrder: "asc" }],
      },
    },
  })

  if (!event) return notFoundResponse()
  const kind = eventKindOf(event.kind)
  const say = exportTexts(kind)
  const caption = sectorFilterCaption(sectorTexts(kind), sector.filter)

  // ── Build 3 global sections ───────────────────────────────────────────────
  const dayMap = new Map<string, { date: Date; shifts: ShiftRow[] }>()
  for (const shift of event.shifts) {
    const key = shift.date.toISOString().split("T")[0]
    if (!dayMap.has(key)) dayMap.set(key, { date: shift.date, shifts: [] })
    const shiftRow: ShiftRow = {
      ...(shift as unknown as ShiftRow),
      registrations: shift.registrations.filter((r: { status: string }) => r.status === "active"),
      waitlistEntries: shift.registrations
        .filter((r: { status: string }) => r.status === "waiting" || r.status === "offered")
        .map((r: { volunteer: VolData; status: string; waitingPosition?: number | null }) => ({
          volunteer: r.volunteer,
          status: r.status,
          position: r.waitingPosition ?? null,
        })),
    }
    dayMap.get(key)!.shifts.push(shiftRow)
  }

  const showWaitlist = [...dayMap.values()].some(({ shifts }) =>
    shifts.some((s) => s.waitlistEntries.length > 0)
  )

  const showSchedule = (event.showSchedule as ShowEntry[] | null) ?? []

  // By sector (#1147), once the event adopted sectors: each poste's sector over the whole event.
  let bySector: PdfSectors | undefined
  if (sectorsAdopted(event)) {
    const sectorOf: Record<string, string | null> = {}
    for (const role of new Set(event.shifts.map((s) => s.roleName))) sectorOf[role] = roleSectorOf(event.shifts.filter((s) => s.roleName === role))
    bySector = { sectors: event.sectors, sectorOf }
  }

  let allGantts = ""
  let allRecaps = ""
  for (const [key, { date, shifts }] of dayMap) {
    const dayShows = showSchedule.filter((s) => s.date === key)
    const { gantt, recap } = buildDayParts(date, shifts, dayShows, showWaitlist, bySector, kind)
    allGantts += gantt
    allRecaps += recap
  }

  // Event-wide places, for the one stats line under the title: the visible « 814/1152 inscrits »
  // stays hidden from screen readers, which get the same figures in words instead of a bare slash.
  const totalCapacity = event.shifts.reduce((n, s) => n + s.capacity, 0)
  const totalFilled = event.shifts.reduce((n, s) => n + s.registrations.filter((r) => r.status === "active").length, 0)
  const statsHtml = totalCapacity > 0
    ? `<p class="event-stats"><span aria-hidden="true">${say("filled", { filled: totalFilled, capacity: totalCapacity })}</span><span class="sr-only">${placesInWords(staffingStateTexts, totalFilled, totalCapacity)}</span></p>`
    : ""

  const volMap = new Map<string, VolData>()
  for (const shift of event.shifts) {
    for (const reg of directoryRegistrations(shift.registrations, showWaitlist)) {
      const volEmail = reg.volunteer.email ?? ""
      // Phone given for a registration first, else the profile's (see contactPhone).
      const phone = contactPhone(reg)
      const known = volMap.get(volEmail)
      if (!known) volMap.set(volEmail, { ...reg.volunteer, phone })
      else if (!known.phone && phone) volMap.set(volEmail, { ...known, phone })
    }
  }
  const allVols = [...volMap.values()].sort((a, b) =>
    a.lastName.localeCompare(b.lastName, "fr") || a.firstName.localeCompare(b.firstName, "fr")
  )
  const volRows = allVols.map((v) => `<tr>
    <td>${esc(v.lastName)}</td>
    <td>${esc(v.firstName)}</td>
    <td>${esc(v.email ?? "")}</td>
    <td>${esc(v.phone ?? "")}</td>
  </tr>`).join("")

  const ts = dateText(new Date(), currentLocale(), { dateStyle: "short", timeStyle: "short", timeZone: orgTimeZone(event.organization) })

  const html = `<!DOCTYPE html>
<html lang="${currentLocale()}">
<head>
  <meta charset="UTF-8">
  <title>${say("title", { event: esc(event.title) })}${caption ? ` – ${esc(caption)}` : ""}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 11px;
      color: #111827;
      background: #fff;
      padding: 20px 24px;
    }

    /* ── Print button ─────────────────────────────────────────────────── */
    .toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 18px;
      padding-bottom: 14px;
      border-bottom: 2px solid #E5E7EB;
    }
    .print-btn {
      background: #1E40AF;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 8px 18px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .print-btn:hover { background: #1E3A8A; }
    @media print { .toolbar { display: none; } }

    /* ── Header ───────────────────────────────────────────────────────── */
    .event-title { font-size: 17px; font-weight: 700; color: #111827; }
    .event-meta  { font-size: 10px; color: #374151; margin-top: 3px; }
    .event-stats { font-size: 10px; color: #374151; margin: 0 0 10px; }

    /* ── Sections ─────────────────────────────────────────────────────── */
    .section { margin-bottom: 28px; }
    .section-title {
      font-size: 13px;
      font-weight: 700;
      color: #1E40AF;
      margin-bottom: 10px;
      padding-bottom: 4px;
      border-bottom: 2px solid #BFDBFE;
    }
    /* A day's Frise is often taller than a page: \`avoid\` on the whole block pushed it to page 2 and
       left the « Planning » heading alone on page 1 (#966). The block now breaks between rows (rows
       stay whole, the header repeats) and each heading stays with what follows it. */
    .day-block { margin-bottom: 14px; }
    .section-title, .day-sub-title { page-break-after: avoid; break-after: avoid; }
    thead { display: table-header-group; }
    .day-sub-title {
      font-size: 11px;
      font-weight: 700;
      color: #111827;
      margin-bottom: 5px;
      text-transform: capitalize;
    }

    /* ── Tables ───────────────────────────────────────────────────────── */
    table { border-collapse: collapse; margin-bottom: 4px; width: 100%; }
    th, td {
      border: 1px solid #9CA3AF;
      padding: 4px 6px;
      overflow: hidden;
      text-overflow: ellipsis;
      vertical-align: middle;
    }
    th {
      background: #E5E7EB;
      font-weight: 700;
      font-size: 10px;
      color: #111827;
      white-space: nowrap;
    }
    tr { page-break-inside: avoid; break-inside: avoid; }
    .center { text-align: center; }

    /* ── Gantt ────────────────────────────────────────────────────────── */
    /* Fixed layout over the page width (#923): the colgroup scales the time axis to the page
       instead of each 15-minute slot claiming a minimum width and pushing the evening off it. */
    .gantt-table { table-layout: fixed; width: 100%; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); border: 0; white-space: nowrap; }
    /* The hour label sits on the hour line and runs over the next (unlabelled) slots. */
    .slot-th  {
      text-align: left; font-size: 10px; padding: 2px 0 2px 2px; overflow: visible;
      color: #374151; border-left: 1px solid #9CA3AF; border-right: 1px solid #9CA3AF;
    }
    .gantt-table .empty-cell, .gantt-table .show-empty-cell { padding: 0; }
    .gantt-table .shift-cell, .gantt-table .show-band-cell { padding: 3px 3px; overflow-wrap: anywhere; }
    .hour-th  { border-left: 2px solid #374151 !important; font-weight: 700; color: #111827; font-size: 10px; }
    .hour-mark { border-left: 2px solid #9CA3AF !important; }

    /* A sector's first row (#1147): bold, framed, readable without its background in print. */
    .sector-row .sector-cell { text-align: left; font-weight: 700; font-size: 10px; padding: 4px 6px; background: #F3F4F6; border-top: 2px solid #374151; }

    .role-cell {
      text-align: left;
      background: #DBEAFE;
      color: #1E3A8A;
      font-weight: 700;
      font-size: 10px;
      border: 1px solid #93C5FD;
      border-top: 2px solid #1E40AF;
      white-space: normal;
    }
    .label-cell {
      background: #DBEAFE;
      color: #1E3A8A;
      font-size: 9px;
      font-weight: 400;
      border-right: 1px solid #93C5FD;
      white-space: normal;
    }
    /* Shift cells: darker blue for clear print contrast (survives B&W) */
    .shift-cell {
      background: #1E40AF;
      color: #FFFFFF;
      font-size: 9px;
      font-weight: 600;
      text-align: left;
      vertical-align: top;
      white-space: normal;
      line-height: 1.35;
      border-left: 2px solid #FFFFFF !important;
      border-right: 2px solid #FFFFFF !important;
    }
    .empty-cell { background: #F9FAFB; border-left: 1px solid #D1D5DB; border-right: 1px solid #D1D5DB; }
    .show-active { background: #EFF6FF !important; }
    tr.role-last td, tr.role-last th { border-bottom: 2px solid #FFFFFF !important; }
    tr.role-last .shift-cell { border-bottom: 2px solid #FFFFFF !important; }

    /* ── Show row ─────────────────────────────────────────────────────── */
    .show-row td { border-top: 2px solid #93C5FD; }
    .show-band-cell {
      background: #DBEAFE;
      color: #1E3A8A;
      font-size: 9px;
      font-weight: 600;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .show-empty-cell { border-left: 1px solid #D1D5DB; border-right: 1px solid #D1D5DB; }
    .show-label-cell { background: #DBEAFE; color: #1E3A8A; text-align: left; font-size: 10px; border: 1px solid #93C5FD; }

    /* ── Dense day (#1431): overview strip and 6-hour bands ───────────── */
    /* Same rule and band geometry as the printable day sheet (day-sheet-bands.ts): the overview
       gives one cell per shift with « inscrits/places », each band gets a readable axis, and the
       day's recap table is left out (the bands carry every name and count). */
    .dense-day .gantt-table { margin-top: 4px; }
    .dense-caption { caption-side: top; text-align: left; font-weight: 700; font-size: 10px; color: #111827; padding: 4px 0 3px; }
    .dense-overview .shift-cell { padding: 1px 0; text-align: center; font-size: 9px; line-height: 1.2; border-left: 1px solid #fff !important; border-right: 1px solid #fff !important; }
    .dense-overview .shift-cell strong { font-weight: 700; white-space: normal; }
    /* A white chip keeps the figures legible on the dark shift cells, on screen as on paper. */
    .dense-overview .shift-cell strong, .fill-count { background: #fff; color: #1E40AF; padding: 0 1px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .fill-count { display: inline-block; font-weight: 400; line-height: 1.2; margin-top: 1px; }
    .dense-band .shift-cell { font-size: 11px; }
    .dense-band { margin-bottom: 10px; page-break-inside: avoid; break-inside: avoid; }
    .dense-note { font-size: 10px; color: #374151; margin: 4px 0 0; }
    .mono { font-variant-numeric: tabular-nums; }

    /* ── Recap ────────────────────────────────────────────────────────── */
    .recap-table { width: 100%; }
    .recap-table td { font-size: 10px; white-space: normal; }
    .recap-table th { font-size: 10px; }
    .role-start td { border-top: 2px solid #374151 !important; }
    .role-end   td { border-bottom: 2px solid #374151 !important; }

    /* ── File d'attente ──────────────────────────────────────────────── */
    .waitlist-th  { color: #78350F; background: #FEF3C7 !important; min-width: 120px; font-size: 10px; }
    .waitlist-cell { font-size: 9px; font-style: italic; color: #374151; white-space: normal; vertical-align: top; }

    /* ── Bénévoles ────────────────────────────────────────────────────── */
    .vol-table { width: 100%; }
    .vol-table td { font-size: 10px; white-space: normal; word-break: break-word; }
    .vol-table th { font-size: 10px; }

    /* ── Page breaks ──────────────────────────────────────────────────── */
    .section-planning { page-break-after: always; }
    .section-recap    { page-break-after: always; }

    /* ── Page setup ───────────────────────────────────────────────────── */
    /* Planning section: landscape for wide Gantt tables */
    @page          { size: A4 portrait;  margin: 1cm 1.2cm; }
    @page planning { size: A4 landscape; margin: 1cm 1.5cm; }
    @page recap    { size: A4 portrait;  margin: 1cm 1.2cm; }
    @page vols     { size: A4 portrait;  margin: 1cm 1.2cm; }

    .section-planning { page: planning; }
    .section-recap    { page: recap; }
    .section-vols     { page: vols; }

    @media print {
      body { padding: 0; }
      .section-title { color: #000 !important; border-bottom-color: #000 !important; }
      /* The overview can hold one column per 15-minute shift: 8 px still fits the figures. */
      .dense-overview .shift-cell { font-size: 8px; }
    }

    /* ── Print color fallback (force background printing) ─────────────── */
    @media print {
      .role-cell, .label-cell, .show-band-cell, .show-label-cell { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .shift-cell { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .empty-cell, .show-active { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div class="event-title">${esc(event.title)}</div>
      <div class="event-meta">${say("exportedOn", { date: esc(ts) })}</div>
      ${caption ? `<div class="event-meta"><strong>${esc(caption)}</strong></div>` : ""}
    </div>
    <button type="button" class="print-btn" data-print>${say("print")}</button>
  </div>

  <section class="section section-planning" aria-label="${say("sections.planning")}">
    <h2 class="section-title">${say("sections.planning")}</h2>
    ${statsHtml}
    ${allGantts}
  </section>

  <section class="section section-recap" aria-label="${say("sections.byPoste")}">
    <h2 class="section-title">${say("sections.byPoste")}</h2>
    ${allRecaps}
  </section>

  <section class="section section-vols" aria-label="${say("sections.volunteers")}">
    <h2 class="section-title">${say("sections.volunteers")}</h2>
    <table class="vol-table">
      <thead>
        <tr>
          <th>${say("columns.lastName")}</th><th>${say("columns.firstName")}</th><th>${say("columns.email")}</th><th>${say("columns.phone")}</th>
        </tr>
      </thead>
      <tbody>${volRows}</tbody>
    </table>
  </section>
  ${PRINT_BUTTON_SCRIPT_TAG}
</body>
</html>`

  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  })
}
