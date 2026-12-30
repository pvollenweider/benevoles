"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect, useId, useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { announce } from "@/lib/announce"
import { unsavedRoleOrderRecap, type ActionRecap } from "@/lib/action-recap"
import { roleOrderUnsaved } from "@/lib/role-order"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import { CONNECTION_ERROR, requestJson } from "@/lib/use-submit"
import { flushSync } from "react-dom"
import { fmtRange } from "@/lib/gantt-utils"
import { spokenShift, spokenTimeRange } from "@/lib/spoken-time"
import { focusFirstAvailable, focusFirstAvailableNextFrame, type FocusCandidate } from "@/lib/focus-return"
import { shiftSavedMessage } from "@/lib/shift-editor-form"
import AdminDayTimeline, { type AdminShift } from "./AdminDayTimeline"
import { StaffingStateLabel } from "./StaffingShiftLine"
import { shiftStaffingState } from "@/lib/staffing"
import ShiftSeriesForm from "./ShiftSeriesForm"
import ShiftRecurrenceForm from "./ShiftRecurrenceForm"
import RecurrenceList from "./RecurrenceList"
import type { HolidayCalendar } from "@/lib/shift-recurrence"
import ShiftEditor, { type ShiftFormValues } from "./shifts/ShiftEditor"
import RoleManagerPanel, { type RoleManagerQuestion } from "./shifts/RoleManagerPanel"
import type { AdminRecurrence, RawShift } from "./shifts/types"
import {
  activeShiftsByDay,
  deleteShiftRecapFor,
  eventDates,
  fmtLongDate as fmtDate,
  roleOrder,
  shiftListStatus,
  sortShifts,
  spokenPlaces,
} from "@/lib/shifts-admin"
import type { PosteTaskRow } from "@/lib/poste-tasks"
import StatusBadge from "./StatusBadge"
import { roleSectorOf } from "@/lib/role-settings"
import PlacesSection, { type AdminPlace } from "./shifts/PlacesSection"
import { activeSectors, groupedRoleOrder, groupRolesBySector, managePostesLabel, sectorsAdopted, sectorsManaged, type SectorLike } from "@/lib/sectors"

/** The event's sectors as « Gérer les postes » holds them (#1147). */
export type AdminSector = SectorLike & { archivedAt: string | null }
export type AdminSectorsState = { enabled: boolean; adoptedAt: string | null; sectors: AdminSector[] }

const UNPUBLISHED_NOTICE = "C'était le dernier créneau : l'événement est repassé en brouillon, sa page d'inscription n'est plus accessible."

type Show = { name: string; date: string; startTime: string; endTime: string }

export default function ShiftsManager({
  eventId, eventStartDate, eventEndDate, initialShifts, showSchedule = [], defaultHolidays = "none", initialRecurrences = [], today = "",
  initialSectors = null, mealOnTheGoShown = false, initialPlaces = null, questions = [], overlapsAllowed = false, initialTasks = [],
}: {
  eventId:        string
  eventStartDate: string
  eventEndDate:   string
  /** The tasks of the postes (#1928), for « Gérer les postes ». */
  initialTasks?:  { roleName: string; tasks: PosteTaskRow[] }[] | null
  initialShifts:  RawShift[]
  showSchedule?:  Show[]
  /** Public holidays suggested for a recurring permanence (#866), from the organisation's zone. */
  defaultHolidays?: HolidayCalendar
  /** The event's recurring permanences (#866). */
  initialRecurrences?: AdminRecurrence[]
  /** "YYYY-MM-DD" today in the organisation's zone. */
  today?: string
  /** Sectors (#1147): the event's option, adoption and sectors; null = nothing about sectors on the page. */
  initialSectors?: AdminSectorsState | null
  /** « Repas sur le pouce possible » (#1171, lot 2): shown where the workload protection can be used. */
  mealOnTheGoShown?: boolean
  /** Places of the event (#1171, lot 2): null where the workload protection cannot be used (no section, no field). */
  initialPlaces?: AdminPlace[] | null
  /** The event's active questions (#962), for a poste's answer condition. */
  questions?: RoleManagerQuestion[]
  /** The event allows overlapping shifts (#1467): no per-poste « cumulable » mention nor control. */
  overlapsAllowed?: boolean
}) {
  const formRef   = useRef<HTMLDivElement>(null)
  const dates     = eventDates(eventStartDate, eventEndDate)
  const singleDay = dates.length === 1

  const [shifts, setShifts] = useState<RawShift[]>(initialShifts)
  // Shared by the places section and the shift form, so a place just added can be chosen at once.
  const [places, setPlaces] = useState<AdminPlace[]>(initialPlaces ?? [])
  const [sectorsState, setSectorsState] = useState<AdminSectorsState | null>(initialSectors)
  // Sectors collapsed in the timeline (#1147): one state for every day, all expanded at load.
  const [collapsedSectors, setCollapsedSectors] = useState<ReadonlySet<string>>(new Set())
  function toggleSector(key: string) {
    setCollapsedSectors((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  // The page header (wizard) says « Aucun créneau pour l'instant » from the server's count: refresh
  // it when the first shift appears or the last one goes. Client state survives a refresh.
  const router = useRouter()
  const hasShifts = shifts.some((s) => s.status !== "cancelled")
  const hadShifts = useRef(hasShifts)
  useEffect(() => {
    if (hadShifts.current === hasShifts) return
    hadShifts.current = hasShifts
    router.refresh()
  }, [hasShifts, router])
  const [showForm, setShowForm] = useState(false)
  const [showSeries, setShowSeries] = useState(false)
  const seriesButtonRef = useRef<HTMLButtonElement>(null)
  const seriesPanelId = useId()
  const [showRecurrence, setShowRecurrence] = useState(false)
  const [recurrences, setRecurrences] = useState<AdminRecurrence[]>(initialRecurrences)
  const recurrenceButtonRef = useRef<HTMLButtonElement>(null)
  const recurrencePanelId = useId()
  const [editingId, setEditingId] = useState<string | null>(null)
  // What the shift form opens with; a new key remounts ShiftEditor, which resets its values.
  const [formInitial, setFormInitial] = useState<Partial<ShiftFormValues>>({})
  const [formKey, setFormKey]         = useState(0)
  // « Ajouter un poste dans « S » » (#1147): the sector the form opens in.
  const [formSector, setFormSector]   = useState<{ id: string; name: string } | null>(null)
  const [view, setView]             = useState<"timeline" | "list">("timeline")
  const [showReorder, setShowReorder]     = useState(false)
  const [reorderRoles, setReorderRoles]   = useState<string[]>([])
  const [roleAnnouncement, setRoleAnnouncement] = useState("")
  // « Gérer les postes » is a disclosure for the roles panel; focus comes back to it when the panel closes (#554).
  const manageRolesBtnRef = useRef<HTMLButtonElement>(null)
  const rolesPanelId = useId()
  // A deletion waits for its confirmation (#379): the recap of what it does, then run.
  const [pendingDelete, setPendingDelete] = useState<{ recap: ActionRecap; run: () => Promise<void> } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  // The row whose « Supprimer » opened the modal is gone once the deletion is done: park the focus on the outcome.
  const outcomeRef = useRef<HTMLDivElement>(null)
  // Focus return of the shift editor (#554): back to what opened it (« + Ajouter un créneau » or the
  // row's « Modifier »), else to the add button, else to the outcome status. Never to <body>.
  const addBtnRef = useRef<HTMLButtonElement>(null)
  const editBtnRefs = useRef(new Map<string, HTMLButtonElement>())
  const formOpenerRef = useRef<FocusCandidate>(null)

  function openForm(patch: Partial<ShiftFormValues>, editId: string | null, inSector: { sector: { id: string; name: string }; opener: () => HTMLElement | null | undefined } | null = null) {
    // A getter: the row's « Modifier » may be gone by the time the editor closes (view switched).
    formOpenerRef.current = inSector ? inSector.opener : editId ? () => editBtnRefs.current.get(editId) : () => addBtnRef.current
    flushSync(() => {
      setShowSeries(false)
      setShowRecurrence(false)
      setFormSector(inSector?.sector ?? null)
      setFormInitial(patch)
      setFormKey(k => k + 1)
      setEditingId(editId)
      setShowForm(true)
    })
    const smooth = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    formRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" })
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    focusFirstAvailableNextFrame([formOpenerRef.current, () => addBtnRef.current, () => outcomeRef.current])
  }

  function handleShiftSaved(data: RawShift & { date?: string }, editingId: string | null) {
    const before = editingId ? shifts.find(s => s.id === editingId) : undefined
    const saved = { ...before, ...data, date: (data.date ?? before?.date ?? "").split("T")[0] }
    if (editingId) {
      setShifts(prev => prev.map(s =>
        s.id === editingId
          ? { ...s, ...data, date: data.date?.split("T")[0] ?? s.date, registrationCount: s.registrationCount }
          : s
      ))
    } else {
      setShifts(prev => [...prev, { ...data, date: data.date.split("T")[0], registrationCount: 0 }])
      // A new poste joins the order « Gérer les postes » is editing, so it shows in its sector there.
      if (showReorder) setReorderRoles(prev => prev.includes(saved.roleName) ? prev : [...prev, saved.roleName])
    }
    // A shift saved in a collapsed sector shows again (#1147): it never changes out of sight.
    const sectorKey = roleSectorOf(shifts.filter((s) => s.roleName === saved.roleName && s.status !== "cancelled")) ?? saved.sectorId ?? "none"
    setCollapsedSectors((prev) => {
      if (!prev.has(sectorKey)) return prev
      const next = new Set(prev)
      next.delete(sectorKey)
      return next
    })
    closeForm()
    announce(setRoleAnnouncement, shiftSavedMessage(editingId ? "edited" : "added", saved))
  }

  // ── Series of shifts (#393) ───────────────────────────────────────────────
  function openSeries() {
    setShowForm(false)
    setEditingId(null)
    setShowRecurrence(false)
    setShowSeries(true)
  }

  // ── Recurring permanence (#866) ───────────────────────────────────────────
  function openRecurrence() {
    setShowForm(false)
    setEditingId(null)
    setShowSeries(false)
    setShowRecurrence(true)
  }

  function closeRecurrence() {
    setShowRecurrence(false)
    recurrenceButtonRef.current?.focus()
  }

  function handleRecurrenceCreated(created: AdminShift[], rule: AdminRecurrence) {
    setShifts(prev => [...prev, ...created.map(s => ({ ...s, description: s.description ?? null, internalNotes: s.internalNotes ?? null }))])
    setRecurrences(prev => [...prev, rule])
    announce(setRoleAnnouncement, `${created.length} créneau${created.length > 1 ? "x" : ""} créé${created.length > 1 ? "s" : ""} pour la permanence récurrente.`)
    closeRecurrence()
  }

  function closeSeries() {
    setShowSeries(false)
    seriesButtonRef.current?.focus()
  }

  function handleSeriesCreated(created: AdminShift[]) {
    setShifts(prev => [...prev, ...created.map(s => ({ ...s, description: s.description ?? null, internalNotes: s.internalNotes ?? null }))])
    announce(setRoleAnnouncement, `${created.length} créneau${created.length > 1 ? "x" : ""} créé${created.length > 1 ? "s" : ""}.`)
    closeSeries()
  }

  function handleRecurrenceShiftsChanged(updated: RawShift[]) {
    const byId = new Map(updated.map(s => [s.id, s]))
    setShifts(prev => prev.map(s => byId.has(s.id) ? { ...s, ...byId.get(s.id)!, registrationCount: s.registrationCount } : s))
  }

  function handleRecurrenceShiftsStopped(removedIds: string[], cancelledIds: string[]) {
    const removed = new Set(removedIds)
    const cancelled = new Set(cancelledIds)
    setShifts(prev => prev.filter(s => !removed.has(s.id)).map(s => cancelled.has(s.id) ? { ...s, status: "cancelled" } : s))
  }

  function handleRecurrenceRuleChanged(rule: AdminRecurrence | null, id: string) {
    setRecurrences(prev => rule ? prev.map(r => r.id === id ? rule : r) : prev.filter(r => r.id !== id))
    // A stopped permanence leaves the list with the button that had focus: back to the opener.
    if (!rule) requestAnimationFrame(() => recurrenceButtonRef.current?.focus())
  }

  // ── Callbacks for AdminDayTimeline ────────────────────────────────────────
  function handleCreated(s: AdminShift) {
    setShifts(prev => {
      if (prev.find(x => x.id === s.id)) return prev
      return [...prev, { ...s, description: null, internalNotes: null, locationDetails: null, contactName: null, contactPhone: null, instructions: null }]
    })
  }

  function handleUpdated(s: AdminShift) {
    setShifts(prev => prev.map(x => x.id === s.id
      ? { ...x, ...s, date: (s as RawShift).date ?? x.date }
      : x
    ))
  }

  function handleDeleted(id: string) {
    setShifts(prev => prev.filter(s => s.id !== id))
  }

  function handleDeleteShift(id: string) {
    const shift = shifts.find((s) => s.id === id)
    if (!shift) return
    setDeleteError(null)
    setPendingDelete({
      recap: deleteShiftRecapFor(shift),
      run: () => runDeleteShift(id),
    })
  }

  async function runDeleteShift(id: string) {
    setDeleting(true)
    setDeleteError(null)
    const outcome = await requestJson<{ unpublished?: boolean }>(() => fetch(`/api/admin/shifts/${id}`, { method: "DELETE" }), "Erreur lors de la suppression.", CONNECTION_ERROR)
    setDeleting(false)
    if (!outcome.ok) { setDeleteError(outcome.error); return }
    flushSync(() => { setPendingDelete(null); handleDeleted(id) })
    announce(setRoleAnnouncement, outcome.data?.unpublished ? UNPUBLISHED_NOTICE : "Créneau supprimé.")
    outcomeRef.current?.focus()
  }

  // ── Roles panel (RoleManagerPanel) ────────────────────────────────────────
  const uniqueRoles = roleOrder(shifts)

  function openReorder() {
    setReorderRoles([...uniqueRoles])
    setShowReorder(true)
  }

  function closeReorder() {
    setShowReorder(false)
    focusFirstAvailableNextFrame([() => manageRolesBtnRef.current, () => addBtnRef.current, () => outcomeRef.current])
  }

  /** The poste order as « Gérer les postes » draws it: sector by sector once the event uses sectors. */
  function drawnRoleOrder(roles: string[]): string[] {
    if (!sectorsInUse) return roles
    return groupedRoleOrder(groupRolesBySector(roles, (r) => sectorOf[r], sectorsState.sectors))
  }

  /**
   * « Fermer » or the « Gérer les postes » toggle: an order changed and not saved is never dropped
   * silently, the confirmation modal asks first. « Fermer sans enregistrer » closes both at once and
   * gives focus to the toggle in the same task (the modal's opener is gone with the panel).
   */
  function requestCloseReorder() {
    if (!roleOrderUnsaved(drawnRoleOrder(reorderRoles), drawnRoleOrder(uniqueRoles))) { closeReorder(); return }
    setDeleteError(null)
    setPendingDelete({
      recap: unsavedRoleOrderRecap(),
      run: async () => {
        flushSync(() => {
          setPendingDelete(null)
          setShowReorder(false)
        })
        focusFirstAvailable([() => manageRolesBtnRef.current, () => addBtnRef.current, () => outcomeRef.current])
      },
    })
  }

  function requestRoleDelete(pending: { recap: ActionRecap; run: () => Promise<void> }) {
    setDeleteError(null)
    setPendingDelete(pending)
  }

  function handleRoleDeleted(role: string, unpublished: boolean | undefined) {
    flushSync(() => {
      setPendingDelete(null)
      setShifts(prev => prev.filter(s => s.roleName !== role))
      setReorderRoles(prev => prev.filter(r => r !== role))
    })
    announce(setRoleAnnouncement, unpublished ? `Poste « ${role} » supprimé. ${UNPUBLISHED_NOTICE}` : `Poste « ${role} » supprimé.`)
    outcomeRef.current?.focus()
  }

  // By sector (#1147), once the event adopted sectors: each poste's sector over the whole event.
  const sectorOf: Record<string, string | null> = {}
  for (const role of uniqueRoles) sectorOf[role] = roleSectorOf(shifts.filter((s) => s.roleName === role && s.status !== "cancelled"))
  const sectorsInUse = !!sectorsState && sectorsAdopted({ sectorsEnabled: sectorsState.enabled, sectorsAdoptedAt: sectorsState.adoptedAt })
  const sectorGrouping = sectorsInUse
    ? { sectors: sectorsState.sectors, sectorOf, collapsed: collapsedSectors, onToggle: toggleSector }
    : undefined
  // The shift form asks for the sector first once the event adopted sectors (#1147).
  const editorSectors = sectorsInUse ? activeSectors(sectorsState.sectors).map((s) => ({ id: s.id, name: s.name })) : null
  // With sectors on, « Gérer les postes » is where the sectors are created: shown before any poste.
  const sectorsShown = sectorsManaged(sectorsState ? { sectorsEnabled: sectorsState.enabled, sectorsAdoptedAt: sectorsState.adoptedAt } : null)
  // « Gérer les secteurs et postes » once the event adopted sectors (server-confirmed adoptedAt), like the panel's heading.
  const managePostes = managePostesLabel(sectorsState ? { sectorsEnabled: sectorsState.enabled, sectorsAdoptedAt: sectorsState.adoptedAt } : null)

  // Group by day (all dates, not just those with shifts)
  const shiftsByDay = activeShiftsByDay(shifts)

  const daysWithShifts = dates.filter(d => shiftsByDay[d]?.length > 0)

  const sortedShifts = sortShifts(shifts)
  // The legend explains the minimum (#949) only when a shift has one: otherwise nothing changes.
  const usesMinimum = shifts.some((s) => s.status !== "cancelled" && s.minVolunteers != null)

  return (
    <div className="space-y-8">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {/* View toggle (#554): toggle buttons, no overflow-hidden (it clipped the focus outline);
              the 11px inner radius (12px minus the border) keeps the dark fill inside the rounded border.
              Forced colours: the pressed button is filled with Highlight. Its text keeps the forced
              CanvasText, because Chromium paints a Canvas plate behind text there, and HighlightText
              (often the same as, or close to, Canvas) would make the label invisible. */}
          <div role="group" aria-label="Affichage des créneaux" className="flex rounded-xl border border-gray-200 text-sm">
            <button
              type="button"
              aria-pressed={view === "timeline"}
              onClick={() => setView("timeline")}
              className={`px-3 py-1.5 font-medium transition-colors first:rounded-l-[11px] last:rounded-r-[11px] forced-colors:aria-pressed:bg-[Highlight] ${view === "timeline" ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-gray-50"}`}
            >
              Frise
            </button>
            <button
              type="button"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
              className={`px-3 py-1.5 font-medium transition-colors first:rounded-l-[11px] last:rounded-r-[11px] forced-colors:aria-pressed:bg-[Highlight] ${view === "list" ? "bg-gray-900 text-white" : "text-gray-500 hover:bg-gray-50"}`}
            >
              Liste
            </button>
          </div>
          {(uniqueRoles.length > 0 || sectorsShown) && (
            <button
              ref={manageRolesBtnRef}
              type="button"
              onClick={showReorder ? requestCloseReorder : openReorder}
              aria-expanded={showReorder}
              aria-controls={showReorder ? rolesPanelId : undefined}
              className="text-xs text-gray-500 border border-gray-200 rounded-xl px-3 py-1.5 hover:bg-gray-50 transition-colors flex items-center gap-1.5"
            >
              <svg aria-hidden="true" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4" />
              </svg>
              {managePostes}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            ref={seriesButtonRef}
            type="button"
            onClick={openSeries}
            aria-expanded={showSeries}
            aria-controls={showSeries ? seriesPanelId : undefined}
            className="border border-blue-600 text-blue-700 px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Créer une série
          </button>
          <button
            ref={recurrenceButtonRef}
            type="button"
            onClick={openRecurrence}
            aria-expanded={showRecurrence}
            aria-controls={showRecurrence ? recurrencePanelId : undefined}
            className="border border-blue-600 text-blue-700 px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Répéter un créneau
          </button>
          <button
            ref={addBtnRef}
            type="button"
            onClick={() => openForm(singleDay ? { date: dates[0] } : {}, null)}
            className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            + Ajouter un créneau
          </button>
        </div>
      </div>
      {pendingDelete && (
        <ConfirmActionModal recap={pendingDelete.recap} busy={deleting} error={deleteError} onConfirm={() => void pendingDelete.run()} onCancel={() => setPendingDelete(null)} />
      )}
      {/* Announces shift saves, role actions and series creation, whether or not the roles panel is open. */}
      <div ref={outcomeRef} tabIndex={-1} role="status" className={roleAnnouncement.includes(UNPUBLISHED_NOTICE) ? "text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2 focus:outline-none" : "sr-only"}>{roleAnnouncement}</div>

      {showRecurrence && (
        <ShiftRecurrenceForm
          panelId={recurrencePanelId}
          eventId={eventId}
          eventStart={eventStartDate}
          eventEnd={eventEndDate}
          defaultHolidays={defaultHolidays}
          existingShifts={shifts}
          onCreated={handleRecurrenceCreated}
          onClose={closeRecurrence}
          sectors={editorSectors}
        />
      )}

      <RecurrenceList
        recurrences={recurrences}
        shifts={shifts}
        today={today}
        onShiftsChanged={handleRecurrenceShiftsChanged}
        onShiftsStopped={handleRecurrenceShiftsStopped}
        onRuleChanged={handleRecurrenceRuleChanged}
        onAnnounce={(text) => announce(setRoleAnnouncement, text)}
      />

      {showSeries && (
        <ShiftSeriesForm
          panelId={seriesPanelId}
          eventId={eventId}
          dates={dates}
          existingShifts={shifts}
          onCreated={handleSeriesCreated}
          onClose={closeSeries}
          sectors={editorSectors}
        />
      )}

      {initialPlaces && (
        <PlacesSection eventId={eventId} places={places} setPlaces={setPlaces} onAnnounce={(text) => announce(setRoleAnnouncement, text)} />
      )}

      {/* Role management panel: reorder, rename, delete */}
      <RoleManagerPanel
        open={showReorder}
        panelId={rolesPanelId}
        eventId={eventId}
        shifts={shifts}
        setShifts={setShifts}
        roles={reorderRoles}
        setRoles={setReorderRoles}
        onClose={closeReorder}
        onRequestClose={requestCloseReorder}
        onAnnounce={(text) => announce(setRoleAnnouncement, text)}
        onRequestDelete={requestRoleDelete}
        onDeletingChange={setDeleting}
        onDeleteError={setDeleteError}
        onRoleDeleted={handleRoleDeleted}
        sectorsState={sectorsState}
        setSectorsState={setSectorsState}
        onConfirmDone={() => setPendingDelete(null)}
        onAddPoste={(sector, opener) => openForm(singleDay ? { date: dates[0] } : {}, null, { sector, opener })}
        mealOnTheGoShown={mealOnTheGoShown}
        questions={questions}
        overlapsAllowed={overlapsAllowed}
        initialTasks={initialTasks}
      />

      {/* Quick-add / edit form */}
      {showForm && (
        <ShiftEditor
          key={formKey}
          ref={formRef}
          eventId={eventId}
          dates={dates}
          editingId={editingId}
          initial={formInitial}
          existingShifts={shifts}
          onSaved={handleShiftSaved}
          onCancel={closeForm}
          sectors={editorSectors}
          presetSector={formSector}
          mealOnTheGoShown={mealOnTheGoShown}
          places={initialPlaces ? places : null}
        />
      )}

      {shifts.filter(s => s.status !== "cancelled").length === 0 && !showForm && !showSeries && (
        <div className="text-center py-12 text-gray-500">
          <p>Aucun créneau. Cliquez sur « + Ajouter un créneau », ou « Créer une série » pour plusieurs créneaux d&apos;un coup.</p>
        </div>
      )}

      {/* ── Frise (timeline) view ───────────────────────────────────────────────────── */}
      {/* What the figures on a bar mean (#925), once above the days; each bar's name says it in words. */}
      {view === "timeline" && daysWithShifts.length > 0 && (
        <p className="text-xs text-gray-600 pl-1">
          Sur chaque créneau, « 2/4 inscrits » compte les inscriptions confirmées sur les places du créneau, suivies des places encore libres ou de « Complet » ; l&apos;âge minimum, s&apos;il y en a un, vient en premier. La limite de créneaux par personne et l&apos;accès réservé se règlent sur le poste, dans « {managePostes} ».{overlapsAllowed ? " Les chevauchements sont autorisés pour tout l'événement (paramètres de l'événement)." : " Le cumul avec un autre créneau se règle aussi sur le poste."}
          {usesMinimum && " Un créneau avec un minimum de personnes affiche « sous le minimum (2) » tant qu'il ne l'a pas, encadré de pointillés, puis « minimum atteint » jusqu'à ce qu'il soit complet."}
        </p>
      )}
      {view === "timeline" && daysWithShifts.map(day => (
        <div key={day} className="space-y-2">
          <h2 className="text-xs font-semibold text-gray-600">
            {fmtDate(day)}
          </h2>
          <AdminDayTimeline
            eventId={eventId}
            date={day}
            shifts={shiftsByDay[day]}
            eventShifts={shifts}
            shows={showSchedule.filter(s => s.date === day)}
            roleOrder={uniqueRoles}
            sectorGrouping={sectorGrouping}
            onCreated={handleCreated}
            onUpdated={handleUpdated}
            onDeleted={handleDeleted}
          />
          <p className="text-xs text-gray-600 pl-1">
            À la souris, faites glisser sur la ligne d&apos;un poste pour ajouter un créneau, ou les bords d&apos;un créneau pour changer ses horaires. Au clavier, utilisez « + Ajouter un créneau » ou ouvrez un créneau pour le modifier.
          </p>
        </div>
      ))}

      {/* ── List view ───────────────────────────────────────────────────────── */}
      {view === "list" && sortedShifts.length > 0 && (
        // A scroll region, not overflow-hidden (#987): the actions column was cut off at the right
        // edge of a phone. The table fits 320 px; larger text or zoom scrolls it here, never the page.
        <div role="region" aria-labelledby="shifts-list-caption" tabIndex={0} className="bg-white rounded-xl border border-gray-200 overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <table className="w-full text-sm">
            <caption id="shifts-list-caption" className="sr-only">Liste des créneaux</caption>
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th scope="col" className="text-left px-2 sm:px-4 py-2.5 text-xs font-medium text-gray-500">Date et horaire</th>
                <th scope="col" className="text-left px-2 sm:px-4 py-2.5 text-xs font-medium text-gray-500">Poste</th>
                <th scope="col" className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 hidden sm:table-cell">Places</th>
                <th scope="col" className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 hidden md:table-cell">Statut</th>
                <th scope="col" className="px-2 sm:px-4 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sortedShifts.map(s => (
                <tr key={s.id} className="hover:bg-gray-50">
                  <td className="px-2 sm:px-4 py-3 text-gray-500 text-xs sm:whitespace-nowrap">
                    <p>{fmtDate(s.date)}</p>
                    {/* « 10:00–12:00 » is read « tiret »: the screen reader gets it in words (#587). */}
                    <p className="font-medium text-gray-700">
                      <span aria-hidden="true">{fmtRange(s.startTime, s.endTime)}</span>
                      <span className="sr-only">{spokenTimeRange(s.startTime, s.endTime)}</span>
                    </p>
                  </td>
                  <td className="px-2 sm:px-4 py-3 [overflow-wrap:anywhere]">
                    <p className="font-medium text-gray-800">{s.roleName}</p>
                    {s.label !== s.roleName && <p className="text-xs text-gray-500">{s.label}</p>}
                    {s.minAge != null && <p className="text-[11px] text-gray-500">{s.minAge} ans minimum</p>}
                    {/* A cumulable role (#986): why someone may hold it and an overlapping shift. The
                        event's setting (#1467) supersedes it, so the mention is hidden while on. */}
                    {s.overlapAllowed && !overlapsAllowed && <p className="text-[11px] text-gray-600">Cumulable avec un autre créneau</p>}
                    {/* A role assigned by the organisation only (#1145): why it is not on the public page. */}
                    {s.assignedOnly && <p className="text-[11px] text-gray-600">Attribué par l&apos;organisation</p>}
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell tabular-nums">
                    <p className="text-gray-700 font-medium">
                      <span aria-hidden="true">{s.registrationCount}/{s.capacity}</span>
                      <span className="sr-only">{spokenPlaces(s.registrationCount, s.capacity)}</span>
                    </p>
                    {(s.pendingConfirmationCount ?? 0) > 0 && (
                      <p className="text-[11px] text-amber-800">
                        {s.pendingConfirmationCount} en attente de confirmation par email
                      </p>
                    )}
                    {/* A full row says « Complet » once, in its status badge: the count alone here. */}
                    {s.registrationCount < s.capacity && (
                      <p className="text-[11px] text-green-800">{s.capacity - s.registrationCount} libre{s.capacity - s.registrationCount > 1 ? "s" : ""}</p>
                    )}
                    {/* Against the minimum (#949), only for a shift that has one and isn't full. */}
                    {s.registrationCount < s.capacity && s.minVolunteers != null && (
                      <p className="text-[11px] text-gray-800 mt-0.5"><StaffingStateLabel s={s} state={shiftStaffingState({ ...s, active: s.registrationCount })} /></p>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    {/* One status per row, in the DESIGN.md pair (Complet in blue): a full shift still
                        stored as open no longer shows « Ouvert » next to « Complet ». */}
                    <StatusBadge status={shiftListStatus(s)} />
                  </td>
                  {/* On a phone the two actions stack, so the row fits the screen (#987). */}
                  <td className="px-2 sm:px-4 py-2 whitespace-nowrap">
                    <div className="flex flex-col items-end gap-1 sm:flex-row sm:justify-end sm:gap-1">
                    <button
                      type="button"
                      ref={(el) => { if (el) editBtnRefs.current.set(s.id, el); else editBtnRefs.current.delete(s.id) }}
                      onClick={() => openForm({
                        roleName: s.roleName,
                        label: s.label === s.roleName ? "" : s.label,
                        description: s.description ?? "",
                        date: s.date,
                        startTime: s.startTime,
                        endTime: s.endTime,
                        capacity: s.capacity,
                        minVolunteers: s.minVolunteers ?? "",
                        // Carried through so saving doesn't reset it to emptyShift's 0 default,
                        // which silently dragged the whole role back to the front of the
                        // timeline on every edit (#215) — displayOrder is shared per role
                        // (see reorder-roles/route.ts) and this form has no field for it.
                        displayOrder: s.displayOrder,
                        internalNotes: s.internalNotes ?? "",
                        waitlistEnabled: s.waitlistEnabled ?? false,
                        requiresApproval: s.requiresApproval ?? false,
                        mealOnTheGo: s.mealOnTheGo ?? false,
                        placeId: s.placeId ?? "",
                        minAge: s.minAge ?? "",
                        locationDetails: s.locationDetails ?? "",
                        latitude: s.latitude ?? null,
                        longitude: s.longitude ?? null,
                        contactName: s.contactName ?? "",
                        contactPhone: s.contactPhone ?? "",
                        instructions: s.instructions ?? "",
                      }, s.id)}
                      className="text-xs font-medium text-blue-700 hover:text-blue-900 rounded-xl px-2 py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      {/* Named with the shift (#587): every row has a « Modifier » and a « Supprimer ». */}
                      Modifier{" "}<span className="sr-only">le créneau {spokenShift(s)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteShift(s.id)}
                      className="text-xs font-medium text-red-700 hover:text-red-900 rounded-xl px-2 py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      Supprimer{" "}<span className="sr-only">le créneau {spokenShift(s)}</span>
                    </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
