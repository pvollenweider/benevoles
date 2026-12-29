"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { getBarClasses } from "@/lib/roles"
import { toMin, toMinEnd, fmt, assignLanes, crossesMidnight, hourLabel, showSpan, type GanttShow } from "@/lib/gantt-utils"
import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { barText, shiftListText, shiftViewState, type HeldKind, type TimelineShift } from "@/lib/public-timeline"
import type { ShiftRosterEntry } from "@/lib/shift-roster"
import { rosterSentence } from "@/lib/shift-roster-sentence"
import ShiftInfoList from "@/components/ShiftInfoList"
import { barDetailsText, DETAILS_HOVER_DELAY_MS, type ShiftDetails } from "@/lib/shift-details"
import { useRegistrantWord } from "@/components/public/RegistrantWordContext"
import { RosterSummary } from "@/components/public/RosterName"
import { friseKey, friseTabStop, friseTarget, type FriseRows } from "@/lib/frise-keyboard"
import { chartMinWidth, daySpan, LABEL_W, MAX_PX_PER_MIN, MIN_BAR_W } from "@/lib/frise-geometry"
import { sectorRowGroups, type PublicSector } from "@/lib/sectors"

export { fmt }
export type { TimelineShift }

type Show = GanttShow

const ROW_H   = 44
const LANE_GAP = 4
const GAP     = 4
const SHOW_H  = 22
const AXIS_H  = 18
// The sector band above each group (#1469): room for a name on two lines of text-xs.
const BAND_H  = 32
// The chart is fluid: it takes the whole width of its card and positions everything
// in percent of the day. Below MIN_PX_PER_MIN it stops shrinking and the card scrolls
// horizontally, as on phones; MAX_PX_PER_MIN stops a short day from being stretched.
// LABEL_W, MIN_PX_PER_MIN, MAX_PX_PER_MIN and MIN_BAR_W are shared with the rule that
// computes the width from which the timeline stays readable (src/lib/frise-geometry.ts).
// The faint frame of a full bar, in classes and not inline: an inline outline would hide the focus
// outline, now that a full bar takes the focus (#1075); with the focus, the buttons' one (globals.css).
const FULL_OUTLINE = "not-focus-visible:outline not-focus-visible:outline-[rgba(0,0,0,0.07)]"

export default function DayTimeline({
  shifts,
  shows,
  selected,
  held,
  conflicts,
  onToggle,
  locked = false,
  describedBy,
  limitReachedRoles,
  reservedShiftIds,
  dayLabel,
  roster,
  details,
  shortShifts = false,
  sectors,
}: {
  shifts: TimelineShift[]
  shows: Show[]
  selected: Set<string>
  /** Shifts the visitor already holds, by status (#534): named and drawn as theirs, not offered. */
  held?: Map<string, HeldKind>
  conflicts?: Set<string>
  onToggle: (id: string, status: string) => void
  /** Registrations closed (#463): the schedule stays readable, nothing new can be selected. */
  locked?: boolean
  /** Id of the text explaining why, read with the schedule. */
  describedBy?: string
  /** Roles whose limit per person is reached (#466) → their limit, said on the other bars. */
  limitReachedRoles?: Map<string, number>
  /** Shifts of roles reserved to members (#470) this visitor can't take: shown, not selectable. */
  reservedShiftIds?: Set<string>
  /** The day in words (« samedi 4 juillet »): each day's schedule gets its own name. */
  dayLabel?: string
  /**
   * « Voir qui est inscrit » (#1068), by shift id. The bars stay as they are; one line under the
   * day's chart (outside its scrolling area) says who is on the bar hovered, tapped or focused
   * last, and keeps it until another one; each bar has the same sentence as its description. A
   * bar that can't be chosen lets taps through to its wrapper, which updates the line.
   */
  roster?: Map<string, ShiftRosterEntry> | null
  /**
   * What can be read about a shift before choosing it (#1471), by shift id, only for shifts that
   * have some. The same line under the chart shows it; each bar says the place and where the rest
   * is in its description.
   */
  details?: Map<string, ShiftDetails> | null
  /**
   * The event has a short shift (#1470), decided once for the whole event so every day has the
   * line: it then always says the name, hours and places of the bar pointed at.
   */
  shortShifts?: boolean
  /**
   * The sectors the event groups its shifts by (#1469), in order. When a shift of the day has one,
   * the rows go sector by sector (« Autres postes » last), each group under a band with its name
   * and wrapped in a group named by it; the arrows and the tab stop follow that same order.
   */
  sectors?: PublicSector[]
}) {
  const t = useTranslations("eventSchedule")
  // What the organisation wrote is French, whatever the page's language.
  const ownLang = frenchLang(useLocale())
  const [detailId, setDetailId] = useState<string | null>(null)
  // With details (#1471), the line follows a pointer only after it rests on a bar: on its way down
  // to a link of the line, the pointer crosses other bars, which must not replace it; nor does a
  // rest while the keyboard focus is in the line. A click, a tap or the focus changes it at once.
  // The roster alone keeps its immediate hover: its line has no link to reach.
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lineRef = useRef<HTMLDivElement>(null)
  const word = useRegistrantWord()
  useEffect(() => () => { if (hoverTimer.current) clearTimeout(hoverTimer.current) }, [])
  const hasDetails = (details?.size ?? 0) > 0
  const hasLine = !!roster || hasDetails || shortShifts
  const keyboardInLine = () => !!lineRef.current?.querySelector(":focus-visible")
  const showNow = (id: string) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    setDetailId(id)
  }
  const showAfterRest = (id: string) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current)
    hoverTimer.current = setTimeout(() => { if (!keyboardInLine()) setDetailId(id) }, DETAILS_HOVER_DELAY_MS)
  }
  // A mouse or a hovering pen crosses bars; a touch lands on one.
  const onBarPointer = (id: string, pointerType: string) => {
    if (hasDetails && (pointerType === "mouse" || pointerType === "pen")) showAfterRest(id)
    else showNow(id)
  }
  const cancelRest = () => { if (hoverTimer.current) clearTimeout(hoverTimer.current) }
  // Keyboard (#1075): one tab stop per day, the bar focused or touched last; arrows between bars.
  const [stopId, setStopId] = useState<string | null>(null)
  const bars = useRef(new Map<string, HTMLButtonElement>())
  const hintId = useId()
  const visible = shifts.filter((s) => s.status !== "cancelled")
  if (visible.length === 0) return null

  // One source with the readable-width rule: the span includes the show bands, exactly as the
  // chart draws them (src/lib/frise-geometry.ts).
  const axis = daySpan({ shifts: visible, shows })
  if (!axis) return null
  const { dayStart, dayEnd, span } = axis

  // Position and size as a share of the chart width.
  const pct  = (min: number) => ((min - dayStart) / span) * 100
  const pctW = (s: number, e: number) => Math.max(((e - s) / span) * 100, 0.3)

  const byRole: Record<string, TimelineShift[]> = {}
  const roleMinOrder: Record<string, number> = {}
  for (const s of visible) {
    if (!byRole[s.roleName]) { byRole[s.roleName] = []; roleMinOrder[s.roleName] = s.displayOrder ?? 0 }
    byRole[s.roleName].push(s)
    if ((s.displayOrder ?? 0) < roleMinOrder[s.roleName]) roleMinOrder[s.roleName] = s.displayOrder ?? 0
  }
  const posteOrder = Object.keys(byRole).sort((a, b) => roleMinOrder[a] - roleMinOrder[b])
  // Sector groups (#1469): a poste's sector is shared by its shifts. Not grouped when no shift of
  // the day has a sector, or when « Autres postes » would be the only group.
  const sectorGroups = sectorRowGroups(posteOrder, (role) => byRole[role][0]?.sectorId ?? null, sectors ?? [])
  const roleOrder = sectorGroups ? sectorGroups.flatMap((g) => g.roles) : posteOrder

  // Lane-pack overlapping shifts within each role (same post, same time, different
  // label) onto separate sub-rows instead of letting them stack invisibly.
  const roleLane: Record<string, Record<string, number>> = {}
  const roleHeight: Record<string, number> = {}
  for (const role of roleOrder) {
    const { lane, count } = assignLanes(byRole[role])
    roleLane[role] = lane
    roleHeight[role] = count * ROW_H + (count - 1) * LANE_GAP
    // Render in visual scan order (start time, then lane) so DOM/tab order matches layout.
    byRole[role] = [...byRole[role]].sort((a, b) =>
      toMin(a.startTime) - toMin(b.startTime) || lane[a.id] - lane[b.id])
  }
  // Each bar's state, and the rows the arrows move through, in reading order (#1075). Every bar can
  // take the focus, whether it can be chosen or not; the day's tab stop starts on the first one
  // that can, and follows the focus.
  const viewOf = (shift: TimelineShift) => shiftViewState({ shift, held: held?.get(shift.id), selected: selected.has(shift.id), conflict: conflicts?.has(shift.id) ?? false, reserved: !!reservedShiftIds?.has(shift.id), locked })
  const rows: FriseRows = roleOrder.map((role) => byRole[role].map((s) => ({ id: s.id, start: toMin(s.startTime), end: toMinEnd(s.endTime, s.startTime) })))
  const order = rows.flat().map((b) => b.id)
  const clickableIds = new Set(visible.filter((s) => viewOf(s).clickable).map((s) => s.id))
  const tabStop = friseTabStop(order, clickableIds, stopId)
  const onBarKey = (id: string) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const k = friseKey({ key: e.key, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing })
    if (!k) return
    // Handled even at an end: the arrows never scroll the chart or the page under the focus.
    e.preventDefault()
    const target = friseTarget(rows, id, k.key, k.ctrl)
    if (target) bars.current.get(target)?.focus()
  }

  // One geometry for the label column, the groups and the rows (#1469): a band of BAND_H above each
  // sector group, then its postes. Without groups, the postes one under the other as before.
  const roleTop: Record<string, number> = {}
  const groupTop: number[] = []
  const groupHeight: number[] = []
  let rowsTotalH = 0
  {
    let acc = 0
    for (const [g, roles] of (sectorGroups ? sectorGroups.map((x) => x.roles) : [roleOrder]).entries()) {
      if (sectorGroups) acc += BAND_H
      groupTop[g] = acc
      for (const role of roles) { roleTop[role] = acc; acc += roleHeight[role] + GAP }
      groupHeight[g] = acc - groupTop[g]
    }
    rowsTotalH = acc
  }
  const bandId = (g: number) => `${hintId}-sector-${g}`

  // One poste's row of bars, `offset` above it being its group's top (0 without groups).
  const renderRole = (role: string, offset: number) => (
    <div
      key={role}
      className="absolute inset-x-0"
      style={{ top: roleTop[role] - offset, height: roleHeight[role] }}
    >
      {byRole[role].map((shift) => {
        const heldKind        = held?.get(shift.id)
        // Held wins over everything else: selected, full, waitlist, conflict, reserved.
        // The same rules as the list view (#808): src/lib/public-timeline.ts.
        const view            = viewOf(shift)
        const isRegistered    = !!heldKind
        const isConflict      = view.conflict
        const isFull          = view.full
        const isClosed        = view.closed
        const isEnded         = view.ended
        const isWaitlistable  = view.waitlistable
        const unavail         = view.unavailable
        const isSelected      = view.selected
        const isReserved      = view.reserved
        const state           = view.look
        // A held bar does nothing: no hover darkening suggesting otherwise.
        const barCls          = isRegistered
          ? getBarClasses(shift.roleName, "default", shift.colorKey).split(/\s+/).filter((c) => !c.startsWith("hover:")).join(" ")
          : getBarClasses(shift.roleName, state, shift.colorKey)
        const clickable       = view.clickable
        const fullNoWaitlist  = !isRegistered && isFull && !isWaitlistable
        const startMin        = toMin(shift.startTime)
        const endMin          = toMinEnd(shift.endTime, shift.startTime)
        const laneTop         = roleLane[role][shift.id] * (ROW_H + LANE_GAP)
        const LABEL_H         = 14
        const overnight       = crossesMidnight(shift.startTime, shift.endTime)
        const timeRange       = `${fmt(shift.startTime)}–${fmt(shift.endTime)}`
        const timeLabel       = overnight ? `${timeRange} +1` : timeRange
        // Fallback for bars too narrow for the full range (common on phones: a 45–70min
        // shift at a natural day-wide zoom often lands just under the full-range
        // threshold) — the start time alone, so the bar still says *something* useful
        // instead of going blank. Never used for "En attente", which has no shorter form.
        const timeShort       = fmt(shift.startTime)
        // Longer texts ("22h–02h +1", "En attente") need a wider bar to be shown whole.
        const longText        = overnight || (isSelected && isWaitlistable)
        // Same "N/capacity" indicator as the admin timeline (#243), shown inside the bar
        // itself the same way, so small groups can see at a glance whether a shift has
        // enough room. Skipped once full (the "Complet" / waitlist wording already says
        // all that matters) and on a held bar (its name and tag say what matters).
        const spotsText       = unavail || isRegistered ? null : `${shift.registered}/${shift.capacity}`
        const { ariaLabel, tag, tagShort, subLabel } = barText({
          shift,
          conflict: isConflict,
          held: heldKind,
          selected: isSelected,
          reserved: isReserved,
          locked,
          limitReached: limitReachedRoles?.get(shift.roleName),
        }, t)
        const showSubLabel    = !!tag || !!subLabel

        return (
          // @container: the text inside hides itself when the bar is too narrow for it
          // (the button keeps its full accessible name).
          <div
            key={shift.id}
            onPointerEnter={hasLine ? (e) => onBarPointer(shift.id, e.pointerType) : undefined}
            onPointerLeave={hasLine ? cancelRest : undefined}
            // A touch moves the tab stop too: Safari does not focus a clicked button.
            onClick={() => { setStopId(shift.id); if (hasLine) showNow(shift.id) }}
            onFocus={() => { setStopId(shift.id); if (hasLine) showNow(shift.id) }}
            className="absolute @container focus-within:z-20"
            style={{
              left: `${pct(startMin)}%`,
              width: `${pctW(startMin, endMin)}%`,
              minWidth: MIN_BAR_W,
              top: laneTop,
              height: ROW_H,
            }}
          >
            <button
              ref={(el) => { if (el) bars.current.set(shift.id, el); else bars.current.delete(shift.id) }}
              type="button"
              data-shift-id={shift.id}
              tabIndex={shift.id === tabStop ? 0 : -1}
              // Not `disabled`: a bar that can't be chosen stays reachable with the arrows,
              // says why in its name, and its click does nothing (Enter and Space included).
              aria-disabled={clickable ? undefined : true}
              aria-pressed={clickable ? isSelected : undefined}
              aria-label={ariaLabel}
              aria-describedby={[roster && `roster-bar-${shift.id}`, details?.has(shift.id) && `details-bar-${shift.id}`].filter(Boolean).join(" ") || undefined}
              onClick={() => { if (clickable) onToggle(shift.id, shift.status) }}
              onKeyDown={onBarKey(shift.id)}
              // In forced colours, the GrayText the system gave a disabled bar; a held bar keeps its CanvasText frame.
              className={`absolute inset-x-0 rounded border border-transparent ${roster && !clickable ? "pointer-events-none" : ""} forced-colors:aria-pressed:bg-[Highlight] ${isRegistered ? "forced-colors:border-2 forced-colors:border-[CanvasText]" : "forced-colors:aria-disabled:border-[GrayText]"} forced-colors:aria-disabled:text-[GrayText] flex items-center justify-center overflow-hidden transition-colors ${clickable ? "cursor-pointer" : "cursor-default"} ${fullNoWaitlist ? FULL_OUTLINE : ""} ${barCls}`}
              style={{
                top: 0,
                bottom: showSubLabel ? LABEL_H : 0,
                borderLeft: fullNoWaitlist ? "3px solid rgba(0,0,0,0.08)" : "4px solid rgba(255,255,255,0.7)",
                ...(fullNoWaitlist ? {
                  backgroundColor: "white",
                  backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 6px, rgba(0,0,0,0.06) 6px, rgba(0,0,0,0.06) 8px)",
                } : {}),
                ...(isWaitlistable && !isSelected && !isRegistered ? {
                  backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 5px, rgba(255,255,255,0.35) 5px, rgba(255,255,255,0.35) 7px)",
                } : {}),
              }}
            >
              {isConflict || isReserved || (unavail && !isSelected) ? (
                <span className="inline-flex items-center gap-0.5 text-[10px] px-1 truncate leading-none text-gray-700">
                  {/* Reserved (#470): a lock that fits the narrowest bar, the word when there is room. */}
                  {isReserved && (
                    <svg aria-hidden="true" className="w-2.5 h-2.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 2a4 4 0 00-4 4v2H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-1V6a4 4 0 00-4-4zm2 6V6a2 2 0 10-4 0v2h4z" clipRule="evenodd" />
                    </svg>
                  )}
                  <span className="hidden @min-[64px]:inline">{isReserved ? t("word.reserved") : isEnded ? t("word.ended") : isFull ? t("word.full") : isClosed ? t("word.closed") : ""}</span>
                </span>
              ) : (
                <div className="flex flex-col items-center justify-center gap-0.5 px-1.5 max-w-full overflow-hidden">
                  <div className="flex items-center gap-0.5 max-w-full overflow-hidden">
                    {isRegistered && (
                      // Held (#534): a check in a circle, unlike the plain check of a selection.
                      <svg aria-hidden="true" className="w-3 h-3 text-white flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                      </svg>
                    )}
                    {isSelected && (
                      <svg aria-hidden="true" className="w-2.5 h-2.5 text-white flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                    {isSelected && isWaitlistable ? (
                      <span
                        className="hidden @min-[68px]:inline text-white text-xs font-bold truncate leading-none"
                        style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}
                      >
                        {t("word.waiting")}
                      </span>
                    ) : (
                      <>
                        {/* Narrow bars (common on phones: a 45–70min shift at a natural
                            day-wide zoom often lands here) get the start time alone
                            instead of nothing; the full range takes over once there's
                            room, hiding this one. */}
                        <span
                          className={`hidden @min-[34px]:inline ${longText ? "@min-[92px]:hidden" : "@min-[64px]:hidden"} text-white text-xs font-bold truncate leading-none`}
                          style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}
                        >
                          {timeShort}
                        </span>
                        <span
                          className={`${longText ? "hidden @min-[92px]:inline" : "hidden @min-[64px]:inline"} text-white text-xs font-bold truncate leading-none`}
                          style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}
                        >
                          {timeLabel}
                        </span>
                      </>
                    )}
                  </div>
                  {/* A space between the time and the count: their words stay apart in
                      the visible text that the bar's name must contain (WCAG 2.5.3). */}
                  {spotsText && " "}
                  {spotsText && (
                    // Much lower breakpoint than the time text above: "3/5" is short
                    // enough to fit right alongside the narrow-bar start-time fallback,
                    // and being on its own line it never competes with the selected-state
                    // checkmark for width. The old, higher threshold here left it
                    // invisible on the exact bar sizes common on phones — reported by
                    // beta testers right after #244/#248 shipped.
                    <span
                      className="hidden @min-[34px]:inline text-white text-[9px] font-medium truncate leading-none"
                      style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}
                    >
                      {spotsText}
                    </span>
                  )}
                </div>
              )}
            </button>
            {details?.get(shift.id) && <span id={`details-bar-${shift.id}`} className="sr-only">{barDetailsText(details.get(shift.id)!, t)}</span>}
              {roster && <span id={`roster-bar-${shift.id}`} className="sr-only">{rosterSentence(roster.get(shift.id), "spoken", roster.get(shift.id)?.own ?? false, word, t)}</span>}
            {showSubLabel && (
              <span
                className="absolute inset-x-0 bottom-0 text-[10px] text-gray-600 truncate text-center pointer-events-none"
                style={{ height: LABEL_H, lineHeight: `${LABEL_H}px` }}
                aria-hidden="true"
              >
                {/* A narrow bar (most of them at 390 px) gets the short form of a long
                    tag, so the details after it stay visible; the name has it whole. */}
                {tag && (tagShort ? (
                  <>
                    <span className="@min-[260px]:hidden font-semibold text-gray-800">{tagShort}</span>
                    <span className="hidden @min-[260px]:inline font-semibold text-gray-800">{tag}</span>
                  </>
                ) : <span className="font-semibold text-gray-800">{tag}</span>)}
                {tag && subLabel && " · "}
                {subLabel}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )

  const hours: number[] = []
  for (let h = dayStart / 60; h <= dayEnd / 60; h++) hours.push(h)
  // A long day would print overlapping hour labels: print every other hour.
  const hourStep = hours.length > 14 ? 2 : 1

  const detailShift = hasLine && detailId ? visible.find((s) => s.id === detailId) : undefined
  const detailEntry = detailShift ? roster?.get(detailShift.id) : undefined
  const detailInfo = detailShift ? details?.get(detailShift.id) : undefined

  return (
    <>
    <div
      role="region"
      aria-label={dayLabel ? t("day.timeline", { day: dayLabel }) : t("day.timelineNoDay")}
      aria-describedby={[hintId, describedBy].filter(Boolean).join(" ")}
      className="peer mb-5 rounded-xl border border-gray-100 bg-white overflow-x-auto select-none"
    >
      {/* First in the region: read on entering it; the visible form is under the chart. */}
      <p id={hintId} className="sr-only">{t("keys.spoken")}</p>
      {/* Fluid width; the min-width only sets the point where the card starts to scroll. */}
      <div className="p-3" style={{ minWidth: chartMinWidth(span) }}>
        <div className="relative">

          {/* Label column */}
          <div className="absolute top-0 left-0 flex flex-col z-10" style={{ width: LABEL_W }}>
            {(sectorGroups ? sectorGroups.map((x) => x.roles) : [roleOrder]).map((roles, g) => (
              <Fragment key={g}>
                {/* Under the sector's band, which spans this column too: no white ground here. */}
                {sectorGroups && <div aria-hidden="true" style={{ height: BAND_H }} />}
                {roles.map((role) => (
                  <div
                    key={role}
                    className="flex items-center justify-end pr-2 bg-white"
                    style={{ height: roleHeight[role], marginBottom: GAP }}
                  >
                    <span
                      className="text-[10px] text-gray-600 line-clamp-2 leading-tight text-right"
                      title={role}
                      lang={ownLang}
                    >
                      {role.split(" &")[0].split(" —")[0].trim()}
                    </span>
                  </div>
                ))}
              </Fragment>
            ))}
            <div style={{ height: SHOW_H + AXIS_H }} />
          </div>

          {/* Plot area: everything below is positioned in percent of its width */}
          <div className="relative" style={{ marginLeft: LABEL_W, maxWidth: span * MAX_PX_PER_MIN }}>

            {/* Full-height show bands */}
            {shows.map((show, i) => (
              <div
                key={i}
                className="absolute inset-y-0 bg-indigo-50 border-x border-indigo-100 pointer-events-none z-0"
                style={{
                  left:  `${pct(showSpan(show).start)}%`,
                  width: `${pctW(showSpan(show).start, showSpan(show).end)}%`,
                }}
              />
            ))}

            {/* Shift rows; with sectors (#1469), each group after its band, in a group named by it,
                placed at the group's top with its rows relative to it (DOM order = visual order). */}
            {sectorGroups ? sectorGroups.map((group, g) => (
              <Fragment key={group.id ?? "none"}>
                <div
                  className="absolute z-20 flex items-end border-b border-gray-300 bg-white pb-1 pl-1 forced-colors:border-[CanvasText]"
                  style={{ top: groupTop[g] - BAND_H, height: BAND_H, left: -LABEL_W, right: 0 }}
                >
                  <span id={bandId(g)} className="line-clamp-2 text-xs font-semibold leading-[14px] text-gray-800 break-words" lang={group.id === null ? undefined : ownLang}>{group.id === null ? t("day.noSector") : group.name}</span>
                </div>
                <div role="group" aria-labelledby={bandId(g)} className="absolute inset-x-0" style={{ top: groupTop[g], height: groupHeight[g] }}>
                  {group.roles.map((role) => renderRole(role, groupTop[g]))}
                </div>
              </Fragment>
            )) : roleOrder.map((role) => renderRole(role, 0))}

            {/* Spacer for label rows */}
            <div style={{ height: rowsTotalH }} />

            {/* Show label row */}
            <div className="relative" style={{ height: SHOW_H }}>
              {shows.map((show, i) => (
                <div
                  key={i}
                  className="absolute inset-y-0 bg-indigo-100 rounded-sm flex items-center overflow-hidden px-1"
                  style={{
                    left:  `${pct(showSpan(show).start)}%`,
                    width: `${pctW(showSpan(show).start, showSpan(show).end)}%`,
                  }}
                >
                  <span lang={ownLang} className="text-xs text-indigo-700 font-medium truncate whitespace-nowrap">
                    <span aria-hidden="true">🎪 </span>{show.name}
                  </span>
                </div>
              ))}
            </div>

            {/* Time axis. Purely visual: every shift button carries its own full label. */}
            <div className="relative border-t border-gray-100" style={{ height: AXIS_H }} aria-hidden="true">
              {hours.map((h, i) => (
                (i % hourStep === 0) && (
                  <div
                    key={h}
                    className="absolute top-1 text-xs text-gray-600 leading-none"
                    style={{ left: `${pct(h * 60)}%`, transform: "translateX(-50%)" }}
                  >
                    {hourLabel(h)}
                  </div>
                )
              ))}
            </div>

          </div>
        </div>
      </div>
    </div>
    {hasLine && (
      // Plain text, not live: the focused bar's description says the place and where the rest is.
      // Kept until another bar; a fixed minimum height, so the page does not jump under the pointer.
      <div ref={lineRef} data-frise-detail data-roster-detail={roster ? "" : undefined} className={`-mt-3 mb-5 ${hasDetails ? "min-h-24" : "min-h-16"} text-sm text-gray-700 break-words`}>
        {detailShift ? (
          <>
            {/* The list's own words (#1470): what a bar too narrow for its text cannot show. */}
            {(() => {
              const text = shiftListText(detailShift, viewOf(detailShift), { locked: locked && !selected.has(detailShift.id), limitReached: selected.has(detailShift.id) ? undefined : limitReachedRoles?.get(detailShift.roleName) }, t)
              return (
                <>
                  <p className="font-medium text-gray-900">{text.title}</p>
                  <p>{text.status}{text.details ? ` · ${text.details}` : ""}</p>
                </>
              )
            })()}
            {detailInfo?.description && <p lang={ownLang} className="mt-0.5 whitespace-pre-line">{detailInfo.description}</p>}
            {detailInfo && <ShiftInfoList info={detailInfo.info} className="mt-0.5" />}
            {roster && <p className="mt-0.5"><RosterSummary entry={detailEntry} own={detailEntry?.own ?? false} /></p>}
          </>
        ) : <p>{t(hasDetails ? (roster ? "details.promptRoster" : "details.prompt") : roster ? "details.promptRosterOnly" : "details.promptShort")}</p>}
      </div>
    )}
    {/* Only while a bar has the keyboard focus (never for a mouse or a touch): the keys, in short. */}
    <p aria-hidden="true" data-frise-keys className="hidden peer-has-[:focus-visible]:block -mt-3 mb-5 text-sm text-balance text-gray-600">{t("keys.shown")}</p>
    </>
  )
}
