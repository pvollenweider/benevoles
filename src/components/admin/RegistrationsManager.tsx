"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import Link from "next/link"
import { announce } from "@/lib/announce"
import { UNDO_MS, useDelayedAction } from "@/lib/use-delayed-action"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import { bulkCancelCounts, bulkCancelRecap, bulkLeaderRecap, bulkResendRecap, logLinkFor, type ActionRecap } from "@/lib/action-recap"
import { describeBulkFailure } from "@/lib/form-errors"
import { useState, useMemo, useRef, useId, useEffect } from "react"
import ShiftSelect from "./registrations/ShiftSelect"
import MakeLeaderModal from "./registrations/MakeLeaderModal"
import ManualAddForm from "./registrations/ManualAddForm"
import RequestDecisionModal from "./registrations/RequestDecisionModal"
import BulkActionsBar from "./registrations/BulkActionsBar"
import UndoRemovalBar, { type HoldReason } from "./registrations/UndoRemovalBar"
import RegistrationRow from "./registrations/RegistrationRow"
import { EMPTY_ADD_FORM, personName, type AddFormValues, type Registration } from "./registrations/types"
import { blocksWorkload, workloadByPerson, type WorkloadMode } from "@/lib/workload-view"
import type { PersonalLimits } from "@/lib/workload-policy"
import {
  cancelAnnouncement,
  heldAnnouncement,
  undoneAnnouncement,
  filterRegistrations,
  leaderAnnouncement as leaderAddedAnnouncement,
  leaderDesignatedAnnouncement,
  leaderRoleOptions,
  listCountAnnouncement,
  manualAddManyAnnouncement,
  allowedOverlapMarks,
  resendAnnouncement,
  type ShiftRef,
} from "@/lib/registrations-list"
import { statusBoxClass } from "@/lib/status-message"
import { ATTENDANCE_TRANSITIONS, attendanceStateOf, type AttendanceState, type AttendanceTransition } from "@/lib/attendance-state"
import { messagePageHref, writeToSectorLabel } from "@/lib/targeted-message"
import { bulkAttendanceMessage } from "@/lib/attendance-bulk-message"
import { outsideVolunteeringMessage } from "@/lib/outside-volunteering"

/** Typing in the search box: its count is announced once typing has paused this long. */
const SEARCH_ANNOUNCE_MS = 500

type Props = {
  eventId: string
  initialRegistrations: Registration[]
  shifts: ShiftRef[]
  initialShiftFilter?: string
  /** `?q=` from the global search (#377). */
  initialSearch?: string
  /** `?demandes=1`: open on the requests waiting for a decision (#484). */
  initialRequestsOnly?: boolean
  /** Organisation time zone, for the workload warnings (#465). */
  timeZone: string
  /** How the event judges workload (#465 warnings, or its #1171 protection); warnings by default. */
  workloadMode?: WorkloadMode
  /** False for an activity (#2049): no « Hors bénévolat », as its hours never count. */
  volunteering?: boolean
  /** Personal workload limits by volunteer (#1171, lot 2), for the rows' findings. */
  personalLimits?: Record<string, PersonalLimits>
  /** Answers to the event's custom questions (#483), by volunteer. */
  answersByVolunteer?: Record<string, { label: string; text: string }[]>
  /** The signed-in organizer's email: placing oneself sends no confirmation email (#916). */
  organizerEmail?: string | null
  /** The event's share links per group (#947), for the « Par lien de groupe » filter. */
  groupLinks?: { id: string; name: string }[]
  /** `?lien=`: a link id, or "none" for the sign-ups through no group link. */
  initialGroupFilter?: string
  /** The page's « Secteur » filter (#1170) when one is chosen: « Écrire au secteur … » writes to it. */
  sectorFilter?: { value: string; label: string } | null
  /** The event uses dated availability (#1146, lot B): the add form shows each person's fit, a shift filter links to « Affecter selon les disponibilités ». */
  availability?: boolean
  /** The event allows overlapping shifts (#1467): marks the allowed overlaps, no warning when adding. */
  eventOverlapsAllowed?: boolean
}

// ── Main component ────────────────────────────────────────────────────────────
export default function RegistrationsManager({ eventId, initialRegistrations, shifts, initialShiftFilter, initialSearch, initialRequestsOnly = false, timeZone, workloadMode, personalLimits, answersByVolunteer = {}, organizerEmail = null, groupLinks = [], initialGroupFilter = "", sectorFilter = null, availability = false, eventOverlapsAllowed = false, volunteering = true }: Props) {
  const [registrations, setRegistrations] = useState<Registration[]>(initialRegistrations)
  // Workload per volunteer, from the registrations shown here: the non-blocking #465 warnings, or,
  // on a protected event (#1171), the limits it enforces that a programme no longer respects.
  const mode: WorkloadMode = useMemo(() => workloadMode ?? { kind: "warnings", timeZone }, [workloadMode, timeZone])
  const workload = useMemo(
    () => workloadByPerson(
      registrations.map((r) => ({ volunteerId: r.volunteer.id, status: r.status, shift: r.shift })),
      mode,
      // Each person's birth date and own limits (#1171, lot 2): the minors' and personal limits.
      new Map(registrations.map((r) => [r.volunteer.id, { birthDate: r.volunteer.birthDate ?? null, personal: personalLimits?.[r.volunteer.id] ?? null }])),
    ),
    [registrations, mode, personalLimits],
  )
  // Two shifts at the same hours for one person (#986, #1467): marked on both rows, whatever let it through.
  const allowedOverlaps = useMemo(
    () => allowedOverlapMarks(registrations),
    [registrations],
  )
  const [search, setSearch] = useState(initialSearch ?? "")
  const initialShift = initialShiftFilter ? shifts.find(s => s.id === initialShiftFilter) ?? null : null
  const [roleFilter, setRoleFilter] = useState(initialShift?.roleName ?? "")
  const [shiftFilter, setShiftFilter] = useState(initialShiftFilter ?? "")
  const [showAddForm, setShowAddForm] = useState(false)
  const [requestsOnly, setRequestsOnly] = useState(initialRequestsOnly)
  const [groupFilter, setGroupFilter] = useState(initialGroupFilter)
  const requestsFilterRef = useRef<HTMLInputElement>(null)
  // Sign-up approval (#484): the request being accepted or refused (the dialog owns the message).
  const [decision, setDecision] = useState<{ reg: Registration; kind: "accept" | "refuse" } | null>(null)
  // Manual addition (#402, #465, #466): what has been typed so far, kept while the form is closed.
  const [addForm, setAddForm] = useState<AddFormValues>(EMPTY_ADD_FORM)
  // Each click on « + Ajouter manuellement » starts the form afresh (no error left from before).
  const [addFormOpenings, setAddFormOpenings] = useState(0)
  // The form unmounts on « Annuler » or after an add: the focus goes back to its open button.
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const shiftFilterLabelId = useId()
  const [leaderTarget, setLeaderTarget] = useState<{
    volunteerId: string; volunteerName: string; volunteerEmail: string | null; roleOptions: string[]; defaultRole: string
  } | null>(null)
  // The one message of the status region (#574): an action's result, or the count after a filter
  // change. Each replaces the other entirely, so neither is read again with the next one.
  const [status, setStatus] = useState<{ text: string; count: boolean }>({ text: "", count: false })
  // Bumped by every action result: a count announced a frame later never overwrites a newer result.
  const statusSeq = useRef(0)
  function setActionStatus(text: string) {
    statusSeq.current += 1
    setStatus({ text, count: false })
  }
  function setCountStatus(text: string) {
    setStatus({ text, count: true })
  }
  const [bulkError, setBulkError] = useState<string | null>(null)
  // After a bulk action the toolbar unmounts with the selection: focus lands here instead of body.
  const afterBulkRef = useRef<HTMLParagraphElement>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  // The last failed bulk action, so « Réessayer » repeats it on the selection that was kept (#375).
  const [retry, setRetry] = useState<(() => void) | null>(null)
  // A sensitive action waits for its confirmation (#379): the recap of what it does, then run.
  const [pending, setPending] = useState<{ recap: ActionRecap; run: () => Promise<void> } | null>(null)
  // Where the last action's entries are in the event log.
  const [lastLogLink, setLastLogLink] = useState<string | null>(null)
  // A bulk removal is committed after an undo window (#379): the rows leave the list at once,
  // the request is sent when the window closes, « Annuler » puts them back.
  const undo = useDelayedAction()
  const [held, setHeld] = useState<Registration[]>([])
  const undoRef = useRef<HTMLButtonElement>(null)
  const orderRef = useRef(new Map(initialRegistrations.map((r, i) => [r.id, i])))
  // The countdown waits while the focus or the pointer is on the bar (WCAG 2.2.1).
  const holdReasons = useRef(new Set<HoldReason>())
  function holdWindow(reason: HoldReason) { holdReasons.current.add(reason); undo.pause() }
  function releaseWindow(reason: HoldReason) { holdReasons.current.delete(reason); if (holdReasons.current.size === 0) undo.resume() }

  const uniqueRoles = [...new Set(shifts.map(s => s.roleName))]
  const visibleShifts = roleFilter ? shifts.filter(s => s.roleName === roleFilter) : shifts

  const filtered = filterRegistrations(registrations, { search, role: roleFilter, shiftId: shiftFilter, requestsOnly, groupLink: groupFilter })
  const requestCount = registrations.filter((r) => r.status === "requested").length

  // A filter change is answered with the number of rows left, in the outcome region; an addition or
  // a removal changes the list without a filter change, so it only says its own result (#574).
  // Selects and the checkbox speak at once; the search waits until typing pauses.
  const filteredCount = filtered.length
  const otherFiltersKey = JSON.stringify([roleFilter, shiftFilter, requestsOnly, groupFilter])
  const filtersKey = JSON.stringify([search, otherFiltersKey])
  const announcedFilters = useRef({ all: filtersKey, others: otherFiltersKey })
  useEffect(() => {
    if (announcedFilters.current.all === filtersKey) return
    const say = () => {
      announcedFilters.current = { all: filtersKey, others: otherFiltersKey }
      const seq = statusSeq.current
      announce((text) => { if (text === "" || statusSeq.current === seq) setCountStatus(text) }, listCountAnnouncement(filteredCount))
    }
    if (announcedFilters.current.others !== otherFiltersKey) { say(); return }
    const timer = setTimeout(say, SEARCH_ANNOUNCE_MS)
    return () => clearTimeout(timer)
  }, [filtersKey, otherFiltersKey, filteredCount])

  function openDecision(reg: Registration, kind: "accept" | "refuse") {
    setDecision({ reg, kind })
  }

  // The decision is recorded: the list follows, the outcome is announced, the focus moves on.
  function handleDecided(reg: Registration, kind: "accept" | "refuse", startedAt: Date) {
    setDecision(null)
    // A refused request leaves the list (it no longer holds a spot); an accepted one stays, confirmed.
    setRegistrations((prev) => kind === "accept" ? prev.map((r) => (r.id === reg.id ? { ...r, status: "active" } : r)) : prev.filter((r) => r.id !== reg.id))
    setLastLogLink(logLinkFor(eventId, startedAt))
    announce(setActionStatus, kind === "accept"
      ? `Demande de ${personName(reg)} acceptée${reg.volunteer.email ? " : email de confirmation envoyé" : ""}.`
      : `Demande de ${personName(reg)} refusée${reg.volunteer.email ? " : email envoyé" : ""}.`)
    // The row's buttons are gone with the decision: on to the next request, else back to the filters.
    requestAnimationFrame(() => {
      const next = document.querySelector<HTMLButtonElement>("[data-decision-accept]")
      ;(next ?? requestsFilterRef.current ?? document.getElementById("reg-search"))?.focus()
    })
  }

  function openLeaderModal(reg: Registration) {
    const roleOptions = leaderRoleOptions(registrations, reg.volunteer.id)
    setLeaderTarget({
      volunteerId: reg.volunteer.id,
      volunteerName: `${reg.volunteer.firstName} ${reg.volunteer.lastName}`,
      volunteerEmail: reg.volunteer.email,
      roleOptions,
      defaultRole: reg.shift.roleName, // the row the admin clicked from — sensible default among several
    })
  }

  // ── Bulk actions on the current selection ───────────────────────────────────
  // Uses the full registrations list, not `filtered`: a row selected before a search/filter
  // change hides it must still be included in the bulk action, matching what the toolbar's own
  // "N sélectionnée(s)" count already promises.
  const selectedRegs = registrations.filter((r) => selectedIds.has(r.id))
  const selectedActiveRegs = selectedRegs.filter((r) => r.status === "active")
  // A provisional place waiting for its email confirmation (#1253) can be removed like a
  // registration; the organizer cannot confirm it in the volunteer's place.
  const selectedCancellableRegs = selectedRegs.filter((r) => r.status === "active" || r.status === "unconfirmed")

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const visibleIds = filtered.map((r) => r.id)
      const allSelected = visibleIds.length > 0 && visibleIds.every((id) => prev.has(id))
      if (allSelected) return new Set()
      return new Set(visibleIds)
    })
  }

  // One request for the whole selection (#292): ownership checked for every row up front on the
  // server, all or nothing. Returns null on a request-level failure.
  const BULK_LABELS = { cancel: "Retrait", make_leader: "Désignation des responsables", resend_link: "Renvoi des liens", check_in: "Présence", undo_check_in: "Présence", mark_absent: "Absence", undo_absent: "Absence", mark_left_early: "Départ", undo_left_early: "Départ", mark_outside_volunteering: "Hors bénévolat", unmark_outside_volunteering: "Hors bénévolat" } as const

  /**
   * Runs a bulk action. On a whole-request failure (network, refused, server) it explains what
   * happened and whether anything may have been applied, keeps the selection and returns null;
   * the caller then leaves the rows as they are and « Réessayer » repeats the action (#375).
   */
  async function runBulk(action: keyof typeof BULK_LABELS, ids: string[], again: () => void, extra: { observedShifts?: Record<string, string> } = {}) {
    setRetry(() => again)
    // The alert stays mounted while the retry runs, so a focused « Réessayer » isn't unmounted under the user.
    let res: Response
    try {
      res = await fetch(`/api/admin/events/${eventId}/registrations/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, registrationIds: ids, ...extra }),
        // A removal committed while leaving the page must still reach the server.
        keepalive: true,
      })
    } catch {
      const f = describeBulkFailure({ network: true }, BULK_LABELS[action])
      setBulkError(`${f.title}. ${f.message} ${f.hint}`)
      return null
    }
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      const f = describeBulkFailure({ status: res.status, body }, BULK_LABELS[action])
      setBulkError(`${f.title}. ${f.message} ${f.hint}`)
      return null
    }
    // A 2xx whose body cannot be read (a proxy page, a cut answer, #1805): the action may have been
    // applied, as after a cut connection. Read before anything changes, so the list never stays busy.
    const result = await res.json().catch(() => null) as { done: number; failed?: number; skipped?: number; alreadyLeader?: number; cancelledIds?: string[]; changedIds?: string[]; results?: { id: string; changed: boolean; state: AttendanceState | null; checkedInAt: string | null; moved?: boolean; gone?: boolean }[] } | null
    if (!result || typeof result !== "object") {
      const f = describeBulkFailure({ network: true }, BULK_LABELS[action])
      setBulkError(`${f.title}. ${f.message} ${f.hint}`)
      return null
    }
    setRetry(null)
    setBulkError(null)
    // The alert (and its button) goes away with the result: park the focus on the summary line.
    afterBulkRef.current?.focus()
    return result
  }

  // Lightweight attendance (#399, #1141): mark the selected confirmed people present, absent or
  // gone before the end, or undo it. Each action applies to the rows in its starting state only:
  // present and absent never replace each other directly, and a departure is undone before the
  // presence, so the undo comes first.
  const attendanceOf = (r: Registration) => attendanceStateOf(r)
  const selectedToCheckIn = selectedActiveRegs.filter((r) => attendanceOf(r) === "expected")
  const selectedToUndo = selectedActiveRegs.filter((r) => attendanceOf(r) === "present")
  const selectedToUndoAbsent = selectedActiveRegs.filter((r) => attendanceOf(r) === "absent")
  const selectedToUndoLeftEarly = selectedActiveRegs.filter((r) => attendanceOf(r) === "left_early")
  const activeRegs = registrations.filter((r) => r.status === "active")
  const presentCount = activeRegs.filter((r) => attendanceOf(r) === "present").length
  const absentCount = activeRegs.filter((r) => attendanceOf(r) === "absent").length
  const leftEarlyCount = activeRegs.filter((r) => attendanceOf(r) === "left_early").length
  const activeCount = activeRegs.length

  const handlePresence = (present: boolean) => handleAttendance(present ? "check_in" : "undo_check_in")
  const handleAbsence = (absent: boolean) => handleAttendance(absent ? "mark_absent" : "undo_absent")
  const handleDeparture = (leftEarly: boolean) => handleAttendance(leftEarly ? "mark_left_early" : "undo_left_early")

  async function handleAttendance(transition: AttendanceTransition) {
    const plan = ATTENDANCE_TRANSITIONS[transition]
    const targets = selectedActiveRegs.filter((r) => attendanceOf(r) === plan.from)
    if (targets.length === 0) return
    setBulkBusy(true)
    const startedAt = new Date()
    // The shift each row shows: a person swapped to another shift since the page was read is not
    // marked on a shift this list does not show for them.
    const observedShifts = Object.fromEntries(targets.map((r) => [r.id, r.shift.id]))
    const result = await runBulk(transition, targets.map((r) => r.id), () => handleAttendance(transition), { observedShifts })
    setBulkBusy(false)
    if (!result) return
    setLastLogLink(logLinkFor(eventId, startedAt))
    const changed = new Set(result.changedIds ?? [])
    const at = new Date().toISOString()
    // The state of each requested row after the call, as the server read it: a row changed
    // meanwhile on another device shows what was recorded there, not what was asked here.
    const truth = new Map((result.results ?? []).map((r) => [r.id, r]))
    // The attendance columns a state holds (#1141): a departure keeps the arrival that is still
    // known, a presence has it, and the two states without one clear it.
    const columns = (state: AttendanceState, checkedInAt: string | null, fallback: string | null) =>
      state === "present"
        ? { checkedInAt: checkedInAt ?? at, attendanceStatus: null }
        : state === "left_early"
          ? { checkedInAt: checkedInAt ?? fallback, attendanceStatus: "left_early" }
          : { checkedInAt: null, attendanceStatus: state === "absent" ? "absent" : null }
    setRegistrations((prev) => prev.map((r) => {
      const t = truth.get(r.id)
      // No state for a row the server no longer finds (`gone`): left as shown until the next load.
      if (t?.state) return { ...r, ...columns(t.state, t.checkedInAt, r.checkedInAt ?? at) }
      if (!changed.has(r.id)) return r
      return { ...r, ...columns(plan.to, r.checkedInAt ?? at, r.checkedInAt ?? at) }
    }))
    setSelectedIds(new Set())
    // Changed rows, plus the ones left alone and why (#1598): already recorded elsewhere, or moved/gone.
    const rows = targets.map((r) => {
      const t = truth.get(r.id)
      return { changed: changed.has(r.id), moved: t?.moved, gone: t?.gone }
    })
    const text = bulkAttendanceMessage(transition, targets.length, rows)
    // Cleared first so the same sentence twice in a row is announced again.
    setActionStatus("")
    requestAnimationFrame(() => {
      setActionStatus(text)
      afterBulkRef.current?.focus()
    })
  }

  // Outside volunteering (#1929): reversible, so no confirmation. Each action applies to the
  // confirmed rows in the other state only, like the attendance pairs.
  const selectedToMarkOutside = selectedActiveRegs.filter((r) => !r.outsideVolunteering)
  const selectedToUnmarkOutside = selectedActiveRegs.filter((r) => r.outsideVolunteering)

  async function handleOutsideVolunteering(outside: boolean) {
    const targets = outside ? selectedToMarkOutside : selectedToUnmarkOutside
    if (targets.length === 0) return
    setBulkBusy(true)
    const startedAt = new Date()
    const result = await runBulk(outside ? "mark_outside_volunteering" : "unmark_outside_volunteering", targets.map((r) => r.id), () => handleOutsideVolunteering(outside))
    setBulkBusy(false)
    if (!result) return
    const changed = new Set(result.changedIds ?? [])
    setLastLogLink(changed.size > 0 ? logLinkFor(eventId, startedAt) : null)
    setRegistrations((prev) => prev.map((r) => (changed.has(r.id) ? { ...r, outsideVolunteering: outside } : r)))
    setSelectedIds(new Set())
    // Cleared first so the same sentence twice in a row is announced again.
    setActionStatus("")
    requestAnimationFrame(() => {
      setActionStatus(outsideVolunteeringMessage(outside, targets.length, changed.size))
      afterBulkRef.current?.focus()
    })
  }

  function handleBulkCancel() {
    if (selectedCancellableRegs.length === 0) return
    const shiftIds = new Set(selectedCancellableRegs.map((r) => r.shift.id))
    const waitlisted = registrations.filter((r) => (r.status === "waiting" || r.status === "offered") && shiftIds.has(r.shift.id)).length
    setPending({
      recap: bulkCancelRecap({ ...bulkCancelCounts(selectedRegs), waitlisted: Math.min(waitlisted, selectedCancellableRegs.length) }),
      run: holdBulkCancel,
    })
  }

  /** Puts rows back where they were in the list. */
  function restore(rows: Registration[]) {
    const order = orderRef.current
    setRegistrations((prev) => [...prev, ...rows].sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity)))
  }

  // Step 1 of a removal: the rows leave the list, nothing is sent yet. A removal confirmed while
  // one is already waiting joins it: one window for all of them, restarted, so no batch is
  // committed behind the person's back.
  async function holdBulkCancel() {
    const rows = selectedCancellableRegs
    const ids = new Set(rows.map((r) => r.id))
    const all = [...held, ...rows]
    setPending(null)
    setRegistrations((prev) => prev.filter((r) => !ids.has(r.id)))
    setSelectedIds(new Set())
    setHeld(all)
    setBulkError(null)
    holdReasons.current.clear()
    undo.start(() => void commitBulkCancel(all), { replace: true })
    announce(setActionStatus, heldAnnouncement(all.length, UNDO_MS / 1000))
    // The toolbar is gone with the selection: the focus lands on « Annuler le retrait ».
    requestAnimationFrame(() => undoRef.current?.focus())
  }

  function undoBulkCancel() {
    if (!undo.cancel()) return
    const rows = held
    setHeld([])
    restore(rows)
    announce(setActionStatus, undoneAnnouncement(rows.length))
    afterBulkRef.current?.focus()
  }

  // Step 2, once the window has closed: the request. A failure puts the rows back with « Réessayer ».
  async function commitBulkCancel(rows: Registration[]) {
    const startedAt = new Date()
    const ids = new Set(rows.map((r) => r.id))
    // The bar (and the focused button in it) goes away: park the focus first.
    afterBulkRef.current?.focus()
    setHeld((prev) => prev.filter((r) => !ids.has(r.id)))
    setBulkBusy(true)
    announce(setActionStatus, "Retrait en cours…")
    const result = await runBulk("cancel", rows.map((r) => r.id), () => { setRegistrations((prev) => prev.filter((r) => !ids.has(r.id))); void commitBulkCancel(rows) })
    setBulkBusy(false)
    if (!result) { setActionStatus(""); restore(rows); return }
    const cancelledIds = new Set(result.cancelledIds ?? [])
    const kept = rows.filter((r) => !cancelledIds.has(r.id))
    if (kept.length > 0) restore(kept)
    setLastLogLink(logLinkFor(eventId, startedAt))
    announce(setActionStatus, cancelAnnouncement(cancelledIds.size, kept.length))
  }

  function handleBulkMakeLeader() {
    if (selectedRegs.length === 0) return
    const withEmail = selectedRegs.filter((r) => r.volunteer.email)
    if (withEmail.length === 0) return
    setPending({ recap: bulkLeaderRecap({ people: withEmail.length, withoutEmail: selectedRegs.length - withEmail.length }), run: runBulkMakeLeader })
  }

  async function runBulkMakeLeader() {
    const withEmail = selectedRegs.filter((r) => r.volunteer.email)
    const withoutEmail = selectedRegs.length - withEmail.length
    const startedAt = new Date()
    setBulkBusy(true)
    const result = await runBulk("make_leader", withEmail.map((r) => r.id), () => runBulkMakeLeader())
    setBulkBusy(false)
    if (!result) { setPending(null); return }
    // Already leader of that role counts as done from the admin's point of view.
    const succeeded = result.done + (result.alreadyLeader ?? 0)
    const failed = 0
    setSelectedIds(new Set())
    setPending(null)
    setLastLogLink(logLinkFor(eventId, startedAt))
    setActionStatus(leaderAddedAnnouncement(succeeded, failed, withoutEmail))
  }

  // A single selected row opens the modal (lets the admin pick among several roles if the
  // volunteer has more than one registration, and edit name/email before sending) — the same
  // experience the old per-row button gave. Several rows fall back to the bulk flow below, which
  // auto-assigns each person to their own row's shift role with no per-person confirmation step.
  function handleMakeResponsibleClick() {
    if (selectedRegs.length === 1) { openLeaderModal(selectedRegs[0]); return }
    handleBulkMakeLeader()
  }

  function handleBulkResendLink() {
    const resendable = selectedRegs.filter((r) => r.status === "active" && r.volunteer.email)
    if (resendable.length === 0) return
    const people = new Set(resendable.map((r) => r.volunteer.email)).size
    setPending({ recap: bulkResendRecap({ people }), run: runBulkResendLink })
  }

  async function runBulkResendLink() {
    const resendable = selectedRegs.filter((r) => r.status === "active" && r.volunteer.email)
    const startedAt = new Date()
    setBulkBusy(true)
    const result = await runBulk("resend_link", resendable.map((r) => r.id), () => runBulkResendLink())
    setBulkBusy(false)
    if (!result) { setPending(null); return }
    // One email per volunteer, even with several of their rows selected.
    const succeeded = result.done
    const failed = result.failed ?? 0
    setSelectedIds(new Set())
    setPending(null)
    setLastLogLink(logLinkFor(eventId, startedAt))
    setActionStatus(resendAnnouncement(succeeded, failed))
  }

  function handleAdded(newRegs: Registration[]) {
    setRegistrations((prev) => [...newRegs, ...prev])
    setAddForm(EMPTY_ADD_FORM)
    setShowAddForm(false)
    addButtonRef.current?.focus()
    // No journal link: the one left from an earlier action would not be about this addition.
    setLastLogLink(null)
    announce(setActionStatus, manualAddManyAnnouncement(personName(newRegs[0]), newRegs.map((r) => r.shift), newRegs[0].outsideVolunteering ?? false))
  }

  function handleAddCancel() {
    setShowAddForm(false)
    addButtonRef.current?.focus()
  }

  return (
    <div className="space-y-4">
      {pending && (
        <ConfirmActionModal recap={pending.recap} busy={bulkBusy} onConfirm={() => void pending.run()} onCancel={() => setPending(null)} />
      )}
      {decision && (
        <RequestDecisionModal
          key={`${decision.reg.id}-${decision.kind}`}
          eventId={eventId}
          reg={decision.reg}
          kind={decision.kind}
          availability={availability}
          waitlist={registrations.some((r) => r.shift.id === decision.reg.shift.id && r.status === "waiting")}
          onCancel={() => setDecision(null)}
          onDecided={(startedAt) => handleDecided(decision.reg, decision.kind, startedAt)}
        />
      )}
      {/* The one live region of the page, one message at a time: an action's result (visible) or the
          count after a filter change (screen readers only, the box hidden). */}
      <p role="status" aria-live="polite" className={status.text && !status.count ? `${statusBoxClass("success")} flex flex-wrap items-center gap-x-3 gap-y-1` : "sr-only"}>
        {status.text && <span>{status.text}</span>}
        {status.text && !status.count && lastLogLink && (
          <Link href={lastLogLink} className="font-medium text-blue-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">Voir cette action dans le journal</Link>
        )}
      </p>
      {held.length > 0 && undo.secondsLeft !== null && (
        <UndoRemovalBar
          count={held.length}
          secondsLeft={undo.secondsLeft}
          undoButtonRef={undoRef}
          onUndo={undoBulkCancel}
          onRemoveNow={() => undo.flush()}
          onHold={holdWindow}
          onRelease={releaseWindow}
        />
      )}
      {bulkError && (
        <div role="alert" aria-busy={bulkBusy || undefined} className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{bulkError}</span>
          {retry && (
            <button type="button" onClick={() => { if (!bulkBusy) retry() }} aria-disabled={bulkBusy || undefined} className={`font-medium underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 ${bulkBusy ? "opacity-60" : ""}`}>
              {bulkBusy ? "Nouvel essai…" : "Réessayer"}
            </button>
          )}
        </div>
      )}
      {/* The title says who is present now. Someone who left before the end is not among the
          présents, and the line never says « personne encore marqué présent » about them: their
          count is named instead (#1141 a11y pre-review). */}
      <p ref={afterBulkRef} tabIndex={-1} className={`text-sm text-gray-700 focus:outline-none ${presentCount > 0 || absentCount > 0 || leftEarlyCount > 0 ? "" : "sr-only"}`}>
        {presentCount > 0
          ? <><span className="font-medium text-green-800">{presentCount} présent{presentCount > 1 ? "s" : ""}</span> sur {activeCount} inscrit{activeCount > 1 ? "s" : ""}</>
          : leftEarlyCount > 0
            ? `${activeCount} inscrit${activeCount > 1 ? "s" : ""}, aucun présent`
            : `${activeCount} inscrit${activeCount > 1 ? "s" : ""}, personne encore marqué présent`}
        {absentCount > 0 ? `, ${absentCount} absent${absentCount > 1 ? "s" : ""}` : ""}
        {leftEarlyCount > 0 ? `, ${leftEarlyCount} parti${leftEarlyCount > 1 ? "s" : ""} avant la fin` : ""}.
      </p>

      <div className="flex gap-3 flex-wrap">
        <label htmlFor="reg-search" className="sr-only">Rechercher un bénévole</label>
        <input
          id="reg-search"
          type="text"
          placeholder="Rechercher (nom, email…)"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 min-w-48 border border-gray-500 rounded-xl px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
        />
        <label htmlFor="role-filter" className="sr-only">Filtrer par poste</label>
        <select
          id="role-filter"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value)
            if (shiftFilter) {
              const s = shifts.find(x => x.id === shiftFilter)
              if (s && e.target.value && s.roleName !== e.target.value) setShiftFilter("")
            }
          }}
          className="border border-gray-500 rounded-xl px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Tous les postes</option>
          {uniqueRoles.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        {groupLinks.length > 0 && (
          <>
            <label htmlFor="group-link-filter" className="sr-only">Filtrer par lien de groupe</label>
            <select
              id="group-link-filter"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="border border-gray-500 rounded-xl px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Tous les liens de groupe</option>
              {groupLinks.map((l) => <option key={l.id} value={l.id}>Lien : {l.name}</option>)}
              <option value="none">Sans lien de groupe</option>
            </select>
          </>
        )}
        {(requestCount > 0 || requestsOnly) && (
          <label className="flex items-center gap-2 border border-amber-300 bg-amber-50 text-amber-950 rounded-xl px-3 py-2 text-sm font-medium cursor-pointer">
            <input ref={requestsFilterRef} type="checkbox" checked={requestsOnly} onChange={(e) => setRequestsOnly(e.target.checked)} className="h-4 w-4 rounded border-gray-500" />
            Demandes à traiter ({requestCount})
          </label>
        )}
        {/* How many rows are on the list, always up to date for reading; not a live region: a
            filter change says it through the outcome region above, an addition does not. */}
        <p className="sr-only">{listCountAnnouncement(filtered.length)}</p>
        <span id={shiftFilterLabelId} className="sr-only">Filtrer par créneau</span>
        <div className="min-w-64">
          <ShiftSelect
            labelledBy={shiftFilterLabelId}
            shifts={visibleShifts}
            value={shiftFilter}
            onChange={setShiftFilter}
            placeholder="Tous les créneaux"
            nullable
          />
        </div>
        <Link
          href={messagePageHref(eventId, { shiftId: shiftFilter, roleName: roleFilter, sector: sectorFilter?.value })}
          className="border border-gray-300 text-gray-800 px-4 py-2 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {shiftFilter ? "Écrire à ce créneau" : roleFilter ? "Écrire à ce poste" : sectorFilter ? writeToSectorLabel(sectorFilter) : "Écrire aux bénévoles"}
        </Link>
        <button
          ref={addButtonRef}
          onClick={() => { setShowAddForm(true); if (!showAddForm) setAddFormOpenings((n) => n + 1); setAddForm((f) => ({ ...f, shiftId: shiftFilter || f.shiftId })) }}
          className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          + Ajouter manuellement
        </button>
        {availability && shiftFilter && (
          <Link
            href={`/admin/events/${eventId}/availability/assign?shift=${encodeURIComponent(shiftFilter)}`}
            className="min-h-11 inline-flex items-center text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Voir qui est disponible pour ce créneau
          </Link>
        )}
      </div>

      {showAddForm && (
        <ManualAddForm
          key={addFormOpenings}
          volunteering={volunteering}
          eventId={eventId}
          shifts={shifts}
          registrations={registrations}
          timeZone={timeZone}
          workloadMode={mode}
          organizerEmail={organizerEmail}
          availability={availability}
          form={addForm}
          onFormChange={setAddForm}
          onAdded={handleAdded}
          onCancel={handleAddCancel}
          eventOverlapsAllowed={eventOverlapsAllowed}
        />
      )}

      {selectedIds.size > 0 && (
        <BulkActionsBar
          selectedCount={selectedIds.size}
          toCheckInCount={selectedToCheckIn.length}
          toUndoCount={selectedToUndo.length}
          toMarkAbsentCount={selectedToCheckIn.length}
          toUndoAbsentCount={selectedToUndoAbsent.length}
          toMarkLeftEarlyCount={selectedToUndo.length}
          toUndoLeftEarlyCount={selectedToUndoLeftEarly.length}
          toMarkOutsideCount={volunteering ? selectedToMarkOutside.length : 0}
          toUnmarkOutsideCount={volunteering ? selectedToUnmarkOutside.length : 0}
          activeCount={selectedCancellableRegs.length}
          noneWithEmail={selectedRegs.every((r) => !r.volunteer.email)}
          noActiveWithEmail={selectedActiveRegs.every((r) => !r.volunteer.email)}
          busy={bulkBusy}
          onPresence={handlePresence}
          onAbsence={handleAbsence}
          onDeparture={handleDeparture}
          onOutsideVolunteering={handleOutsideVolunteering}
          onMakeResponsible={handleMakeResponsibleClick}
          onResendLink={handleBulkResendLink}
          onCancelRegistrations={handleBulkCancel}
          onClearSelection={() => setSelectedIds(new Set())}
        />
      )}

      {filtered.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <p>{registrations.length === 0 ? "Aucune inscription." : requestsOnly && requestCount === 0 ? "Aucune demande à traiter." : "Aucun résultat."}</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <caption className="sr-only">Inscriptions</caption>
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th scope="col" className="px-4 py-2.5 w-8">
                  <label className="sr-only" htmlFor="reg-select-all">Sélectionner toutes les inscriptions visibles</label>
                  <input
                    id="reg-select-all"
                    type="checkbox"
                    checked={filtered.length > 0 && filtered.every((r) => selectedIds.has(r.id))}
                    ref={(el) => {
                      if (el) el.indeterminate = selectedIds.size > 0 && !filtered.every((r) => selectedIds.has(r.id))
                    }}
                    onChange={toggleSelectAllVisible}
                    className="rounded border-gray-500"
                  />
                </th>
                <th scope="col" className="text-left px-4 py-2.5 text-xs font-medium text-gray-500">Bénévole</th>
                <th scope="col" className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 hidden sm:table-cell">Créneau</th>
                <th scope="col" className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 hidden md:table-cell">Source</th>
                <th scope="col" className="text-left px-4 py-2.5 text-xs font-medium text-gray-500 hidden md:table-cell">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((reg) => (
                <RegistrationRow
                  key={reg.id}
                  reg={reg}
                  timeZone={timeZone}
                  selected={selectedIds.has(reg.id)}
                  onToggleSelected={() => toggleSelected(reg.id)}
                  onDecision={(kind) => openDecision(reg, kind)}
                  answers={answersByVolunteer[reg.volunteer.id] ?? []}
                  workload={workload.get(reg.volunteer.id) ?? []}
                  workloadBlocks={blocksWorkload(mode)}
                  overlapsWith={allowedOverlaps.get(reg.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {leaderTarget && (
        <MakeLeaderModal
          eventId={eventId}
          volunteerName={leaderTarget.volunteerName}
          volunteerEmail={leaderTarget.volunteerEmail}
          roleOptions={leaderTarget.roleOptions}
          defaultRole={leaderTarget.defaultRole}
          onClose={() => setLeaderTarget(null)}
          onDone={(roleName) => {
            setActionStatus(leaderDesignatedAnnouncement(leaderTarget.volunteerName, roleName))
            setLeaderTarget(null)
          }}
        />
      )}
    </div>
  )
}
