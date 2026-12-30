"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { openWeeksError, openWeeksFormFrom, openWeeksPayload, type OpenWeeksForm } from "@/lib/open-weeks-form"
import OpenWeeksFields, { NewEventOpenWeeks, OPEN_WEEKS_COUNT_ID } from "@/components/admin/OpenWeeksFields"
import { useContext, useEffect, useRef, useState } from "react"
import { ACCENT_KEYS, eventAccent } from "@/lib/event-accent"
import CoordinatesField from "@/components/admin/CoordinatesField"
import { useRouter } from "next/navigation"
import { WINDOW_ORDER_ERROR, localWindowOrderInvalid } from "@/lib/registration-window"
import { isCompleteTime, addMinutes } from "@/lib/gantt-utils"
import { LISTED_FIELD_HELP, LISTED_FIELD_LABEL, UNLISTED_HINT, visibilityLabel } from "@/lib/event-visibility"
import { announce } from "@/lib/announce"
import { type SaveFailure, type SaveState, formatSavedAt, saveErrorText, saveFailure, shouldAnnounceSaved, visibleSaveText } from "@/lib/event-autosave"
import { DAY_CONTACT_NAME_MAX, DAY_CONTACT_PHONE_MAX } from "@/lib/day-contact"
import { EVENT_LOCATION_MAX, EVENT_TITLE_MAX, MARKDOWN_TEXT_MAX, SHOW_NAME_MAX } from "@/lib/text-limits"
import { ROSTER_DOC_LINKS, ROSTER_DOC_TOPIC, ROSTER_ENABLE_REMINDER, ROSTER_SETTING_HINT, ROSTER_SETTING_LABEL } from "@/lib/shift-roster-text"
import DocMoreLink from "@/components/DocMoreLink"
import { CANCEL_DEADLINE_CREATE_ERROR, cancelDeadlineFormErrors, cancelDeadlinePayload, type CancelDeadlineForm } from "@/lib/cancel-deadline"
import RequiredMark from "@/components/RequiredMark"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import type { ActionRecap } from "@/lib/action-recap"
import { SHIFT_VIEW_SETTINGS, type ShiftViewSetting } from "@/lib/shift-view"
import { SERIES_REMINDER_CHOICES, type SeriesReminderChoice } from "@/lib/series-reminders"
import { MINIMUM_ALERT_CHOICES, minimumAlertDaysFrom, minimumAlertValue } from "@/lib/minimum-alert"
import { REPLACEMENT_SETTING_HINT, REPLACEMENT_SETTING_LABEL } from "@/lib/replacement-send"
import { TEAM_NOTES_SETTING_HINT, TEAM_NOTES_SETTING_LABEL } from "@/lib/team-notes-copy"
import EventKindRadios from "@/components/admin/EventKindRadios"
import { EVENT_KIND_TITLE } from "@/lib/event-kind-copy"
import type { EventKind } from "@/lib/event-kind"
import { SERIES_DEFAULT_HINT, seriesDefaultEveWarning } from "@/lib/registration-series-copy"

type Show = { name: string; date: string; startTime: string; endTime: string }

type EventFormData = {
  /** « Bénévolat » or « Activité » (#2049): chosen here at the creation, then in its own card. */
  kind?: EventKind
  title: string
  description: string
  location: string
  startDate: string
  endDate: string
  publicInstructions: string
  confirmationMessage: string
  reminderMessage: string
  publicStatus: "draft" | "published" | "archived"
  requirePhone: boolean
  /** Confirmation by email (#1253): a public sign-up without proof of the address reserves its places provisionally until the email link is clicked. Off by default. */
  requireEmailConfirmation: boolean
  /** « Qui est inscrit » (#1068): opt-in names for confirmed volunteers and invited members; a new event starts with the organisation's default. */
  shiftRosterEnabled: boolean
  /** Automatic reminders of this event (J-2, J-1, day-of); the organization's settings still apply. */
  remindersEnabled: boolean
  /** Unlisted events (#414): false = reachable by link only. */
  isListed: boolean
  /** Accent colour of the public page (#300): a palette key, or null for the neutral header. */
  accentColorKey: string | null
  /** Default view of the shifts on the public page (#1407): auto, frise or liste. */
  publicShiftView: ShiftViewSetting
  /** The event allows overlapping shifts (#1467): off by default. */
  overlapsAllowed: boolean
  /** Registration window (#463): the switch, and local « YYYY-MM-DDTHH:MM » (empty = none). */
  registrationsOpen: boolean
  registrationOpensAt: string
  registrationClosesAt: string
  /** Rolling window (#1922): the box and the weeks as typed; saved as openWeeksAhead. */
  openWeeks: OpenWeeksForm
  /** Reminders of series dates (#1933): the event's default, a person's own choice wins. */
  seriesReminderDefault: SeriesReminderChoice
  /** Email to the organisers about shifts still below their minimum (#1924): days before, null = none. */
  minimumAlertDays: number | null
  /** Notes between the teams of a poste (#1928): off by default. */
  teamNotesEnabled: boolean
  replacementCallsEnabled: boolean
  /** Coordinates of the place (#191), or null. */
  latitude: number | null
  longitude: number | null
  /** Day-of contact (#560): shown only to registered volunteers, never on the public page. */
  dayContactName: string
  dayContactPhone: string
  /** Volunteer self-cancellation (#946): until the start, or days and/or hours before each shift. */
  cancelDeadline: CancelDeadlineForm
}

type Props = {
  initialData?: Partial<EventFormData> & { id?: string; showSchedule?: Show[] }
  /** Where to go once created (create mode), `{id}` replaced; defaults to the event page. A
   *  string, not a function: this component is rendered from server pages. */
  createdHref?: string
  /** Organisation time zone, for the registration schedule (#463). */
  timeZone?: string
  /** The event has repeated shifts (rules), so people can sign up to a series (#1933). */
  hasRepeatedShifts?: boolean
  /** Why « la veille » would send nothing for this event (#1933), said under the series default; null when it goes out. */
  seriesEveGap?: "rules" | "organisation" | null
  /** False for an activity (#2049): the settings only volunteering has are not shown. */
  volunteering?: boolean
}

const defaultData: EventFormData = {
  title: "",
  description: "",
  location: "",
  startDate: "",
  endDate: "",
  publicInstructions: "",
  confirmationMessage: "Merci pour ton inscription ! À bientôt.",
  reminderMessage: "",
  publicStatus: "draft",
  requirePhone: false,
  requireEmailConfirmation: false,
  shiftRosterEnabled: false,
  remindersEnabled: true,
  isListed: true,
  accentColorKey: null,
  publicShiftView: "auto",
  overlapsAllowed: false,
  latitude: null,
  longitude: null,
  registrationsOpen: true,
  registrationOpensAt: "",
  registrationClosesAt: "",
  dayContactName: "",
  dayContactPhone: "",
  cancelDeadline: { mode: "start", days: "", hours: "" },
  openWeeks: openWeeksFormFrom(null),
  seriesReminderDefault: "none",
  minimumAlertDays: null,
  teamNotesEnabled: false,
  replacementCallsEnabled: false,
}

/**
 * The body sent for the form: the deadline as two numbers, left out while its fields are invalid
 * (the rest still saves; the errors are shown under the fields).
 */
function eventBody(form: EventFormData) {
  const { cancelDeadline, openWeeks, ...rest } = form
  // A number of weeks typed wrong is left out: the rest still saves, the field says what's wrong.
  const weeks = openWeeksPayload(openWeeks)
  return { ...rest, ...(cancelDeadlinePayload(cancelDeadline) ?? {}), ...(weeks === undefined ? {} : { openWeeksAhead: weeks }) }
}

const emptyShow: Show = { name: "", date: "", startTime: "", endTime: "" }
const inputCls = "w-full border border-gray-500 rounded-xl px-3 py-2.5 text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"

/** The confirmation before overlapping shifts are allowed for the event (#1467). */
const OVERLAPS_ALLOW_RECAP: ActionRecap = {
  title: "Autoriser les créneaux qui se chevauchent ?",
  warning: "Plus aucune inscription ne sera refusée parce que deux créneaux se chevauchent : inscription par les bénévoles, ajout par l'organisation et échanges de créneaux. Une personne pourra être attendue à deux endroits en même temps : pensez à jeter un œil au planning. La protection des pauses et de la charge, si elle est active, garde ses propres règles.",
  confirmLabel: "Autoriser",
  cancelLabel: "Annuler",
  danger: false,
  lines: [],
}

export default function EventForm({ initialData, createdHref, timeZone = "Europe/Zurich", hasRepeatedShifts = false, seriesEveGap = null, volunteering = true }: Props) {
  const router = useRouter()
  const isEdit = !!initialData?.id

  const [form, setForm]       = useState<EventFormData>({ ...defaultData, ...initialData })
  // « La veille » chosen on an event that sends no reminder the day before (#1933).
  const seriesEveWarning = seriesEveGap && form.seriesReminderDefault === "eve" ? seriesDefaultEveWarning(seriesEveGap) : null
  const windowOrderBad = localWindowOrderInvalid(form.registrationOpensAt, form.registrationClosesAt)
  const cancelErrors = cancelDeadlineFormErrors(form.cancelDeadline)
  // The new-event page chooses the window above this form (#1918).
  const newEventOpenWeeks = useContext(NewEventOpenWeeks)
  const [shows, setShows]     = useState<Show[]>(initialData?.showSchedule ?? [])
  const [newShow, setNewShow] = useState<Show>(emptyShow)
  const [addingShow, setAddingShow] = useState(false)
  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [editShow, setEditShow]     = useState<Show>(emptyShow)
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState<string | null>(null)
  // Autosave status in edit mode (#616): visible text, announced text and the failure alert.
  const [save, setSave] = useState<SaveState>({ kind: "idle" })
  const [savedAnnouncement, setSavedAnnouncement] = useState("")
  // The alert's text, kept across a retry (while `save.kind` is transiently "saving" again) and
  // cleared only by the next successful save — separate from `save` so the alert and its
  // « Réessayer » button don't disappear the moment a retry starts. A refused value (#1560)
  // shows the server's sentence without the button: the next edit saves again.
  const [saveError, setSaveError] = useState<SaveFailure | null>(null)
  // « Réessayer » leaves the page when the save goes through or the value is refused: if the
  // focus was on it, it goes to the status line instead of being lost.
  const saveStatusRef = useRef<HTMLParagraphElement>(null)
  const retryFocusedRef = useRef(false)
  useEffect(() => {
    if (saveError?.retry || !retryFocusedRef.current) return
    retryFocusedRef.current = false
    saveStatusRef.current?.focus()
  }, [saveError])
  // Overlapping shifts (#1467): the one button opens the confirmation before turning it on.
  const [overlapsDialogOpen, setOverlapsDialogOpen] = useState(false)
  const [overlapsTurnedOff, setOverlapsTurnedOff] = useState(false)
  const overlapsButtonRef = useRef<HTMLButtonElement>(null)

  const mounted = useRef(false)
  // The last status the server confirmed (each PATCH answers with the saved event), so a
  // refused publication restores what's really stored, not what the page loaded with.
  const savedStatusRef = useRef<EventFormData["publicStatus"]>(initialData?.publicStatus ?? "draft")
  // The dates the server last accepted: new dates refused by the days-off rule (#1171) go back to
  // them, so that the next autosave of another field is not refused again.
  const savedDatesRef = useRef({ startDate: initialData?.startDate ?? "", endDate: initialData?.endDate ?? "" })
  // That refusal, kept until the dates are typed again (a later save of another field keeps it).
  const [datesError, setDatesError] = useState<{ message: string; lines: string[]; workload: boolean } | null>(null)
  // Going back to the saved dates changes the form but is not an edit: that change is not autosaved
  // (it would say « Enregistré » right after « Dates non enregistrées »).
  const skipNextAutosaveRef = useRef(false)
  // Latest state read by saveNow() so a retry sends what's on screen now, not what failed earlier.
  const formRef = useRef(form)
  const showsRef = useRef(shows)
  const saveRef = useRef(save)
  // Whether a save has ever been announced (D11): the first one after load, and the first after
  // an error; later saves only update the visible time, silently.
  const announcedOnceRef = useRef(false)

  useEffect(() => {
    formRef.current = form
    showsRef.current = shows
    saveRef.current = save
  })

  // One save at a time (#1821): a change made while a save is running asks for one more save,
  // sent when the running one ends with what is on screen then. Two PATCHes never race, so an
  // older body can never be stored last nor set the saved dates and time.
  const savingRef = useRef(false)
  const saveAgainRef = useRef(false)
  async function saveNow() {
    if (savingRef.current) { saveAgainRef.current = true; return }
    savingRef.current = true
    try {
      await saveOnce()
    } finally {
      savingRef.current = false
    }
    if (saveAgainRef.current) {
      saveAgainRef.current = false
      await saveNow()
    }
  }

  async function saveOnce() {
    if (!initialData?.id) return
    const previousKind = saveRef.current.kind
    const sent = formRef.current
    setSave({ kind: "saving" })
    try {
      const res = await fetch(`/api/admin/events/${initialData.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...eventBody(sent), showSchedule: showsRef.current }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        if (data?.publicStatus) savedStatusRef.current = data.publicStatus
        savedDatesRef.current = { startDate: sent.startDate, endDate: sent.endDate }
        setError(null)
        setSaveError(null)
        setSave({ kind: "saved", at: formatSavedAt(new Date()) })
        if (shouldAnnounceSaved(previousKind, announcedOnceRef.current)) {
          announcedOnceRef.current = true
          announce(setSavedAnnouncement, "Modifications enregistrées.")
        }
        return
      }
      // A refused publication (no shift yet) is a rule, not a glitch: say it and go back to
      // the last status the server confirmed.
      // New dates refused (workload rule #1171, or shifts left outside the period #1786): back to the saved dates.
      if (res.status === 409 && (data?.code === "workload" || data?.code === "shifts_outside_dates")) {
        const saved = savedDatesRef.current
        skipNextAutosaveRef.current = true
        // Also in the ref: a save waiting behind this one sends the restored dates, not the refused ones.
        formRef.current = { ...formRef.current, startDate: saved.startDate, endDate: saved.endDate }
        setForm((f) => ({ ...f, startDate: saved.startDate, endDate: saved.endDate }))
        setDatesError({ message: typeof data.error === "string" ? data.error : "Dates non enregistrées.", lines: Array.isArray(data.workload) ? data.workload.filter((l: unknown): l is string => typeof l === "string") : [], workload: data.code === "workload" })
        setSave({ kind: "idle" })
        return
      }
      if (res.status === 409) {
        const previous = savedStatusRef.current
        formRef.current = { ...formRef.current, publicStatus: previous }
        setForm((f) => ({ ...f, publicStatus: previous }))
        setError(`${typeof data?.error === "string" ? data.error : "Modification refusée."} Le statut a été remis sur « ${previous === "archived" ? "Archivé" : previous === "published" ? "Publié" : "Brouillon"} ».`)
        setSave({ kind: "idle" })
        return
      }
      console.error("Save error:", res.status)
      setSave({ kind: "error", reason: "server" })
      setSaveError(saveFailure(res.status, data))
    } catch {
      setSave({ kind: "error", reason: "network" })
      setSaveError({ text: saveErrorText("network"), retry: true })
    }
  }

  // Arriving from the review's « Modifier » link (client navigation to #event-reminders) only
  // scrolls: move focus to the box so keyboard and screen-reader users land on it too.
  useEffect(() => {
    if (isEdit && window.location.hash === "#event-reminders") document.getElementById("event-reminders-enabled")?.focus()
    // Same from the review's note on the shift roster (#1068).
    if (window.location.hash === "#event-shift-roster-setting") document.getElementById("event-shift-roster")?.focus()
    // From the poste settings' sentence (#1467): the fieldset is the link target, its button takes the focus.
    if (window.location.hash === "#event-overlaps") document.getElementById("event-overlaps-button")?.focus()
  }, [isEdit])

  // Auto-save in edit mode with 800ms debounce
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    if (!isEdit || !form.title) return
    if (skipNextAutosaveRef.current) { skipNextAutosaveRef.current = false; return }

    const timer = setTimeout(() => { void saveNow() }, 800)

    return () => clearTimeout(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, shows])

  function set(field: keyof EventFormData, value: string) {
    if (field === "startDate" || field === "endDate") setDatesError(null)
    setForm((f) => {
      const next = { ...f, [field]: value }
      if (field === "startDate" && (!f.endDate || f.endDate < value)) {
        next.endDate = value
      }
      return next
    })
  }

  function setCancelDeadline(next: Partial<CancelDeadlineForm>) {
    setForm((f) => {
      const merged = { ...f.cancelDeadline, ...next }
      // Choosing « Plus tôt » with nothing typed yet starts from one day, a valid value.
      if (next.mode === "before" && !merged.days.trim() && !merged.hours.trim()) merged.days = "1"
      return { ...f, cancelDeadline: merged }
    })
  }

  function setShow(field: keyof Show, value: string) {
    setNewShow((s) => {
      const next = { ...s, [field]: value }
      if (field === "startTime" && isCompleteTime(value) && !s.endTime) {
        next.endTime = addMinutes(value, 90)
      }
      return next
    })
  }

  function addShow() {
    if (!newShow.name || !newShow.date || !newShow.startTime || !newShow.endTime) return
    setShows((prev) =>
      [...prev, newShow].sort(
        (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime)
      )
    )
    setNewShow(emptyShow)
    setAddingShow(false)
  }

  function removeShow(idx: number) {
    setShows((prev) => prev.filter((_, i) => i !== idx))
  }

  function startEditShow(idx: number) {
    setEditingIdx(idx)
    setEditShow(shows[idx])
    setAddingShow(false)
  }

  function confirmEditShow() {
    if (!editShow.name || !editShow.date || !editShow.startTime || !editShow.endTime) return
    setShows((prev) =>
      prev.map((s, i) => (i === editingIdx ? editShow : s))
        .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))
    )
    setEditingIdx(null)
  }

  // Create mode: manual submit
  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    // An invalid deadline is never dropped silently (#946): said, and focus on the field to fix.
    if (Object.keys(cancelErrors).length > 0) {
      setError(CANCEL_DEADLINE_CREATE_ERROR)
      document.getElementById(cancelErrors.hours && !cancelErrors.days && !cancelErrors.total ? "event-cancel-hours" : "event-cancel-days")?.focus()
      return
    }
    const openWeeks = newEventOpenWeeks ?? form.openWeeks
    const openWeeksProblem = openWeeksError(openWeeks)
    if (openWeeksProblem) {
      setError(`Semaines à l'avance : ${openWeeksProblem}`)
      document.getElementById(OPEN_WEEKS_COUNT_ID)?.focus()
      return
    }
    setSaving(true)
    setError(null)
    try {
      // Always a draft: shifts come next, and publication is the last step.
      const res = await fetch("/api/admin/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...eventBody({ ...form, openWeeks }), publicStatus: "draft", showSchedule: shows }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(typeof data?.error === "string" ? data.error : "Erreur lors de la création."); return }
      router.push(createdHref ? createdHref.replace("{id}", data.id) : `/admin/events/${data.id}`)
      router.refresh()
    } catch {
      setError("Erreur réseau : l'événement n'a pas été créé. Réessayez.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <form onSubmit={isEdit ? (e) => e.preventDefault() : handleCreate} className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5">

        {/* Autosave status (edit mode, #616): visible time at the top of the form, announced once
            per D11, and a failure alert that stays until the next successful save. */}
        {isEdit && (
          <div className="flex flex-col items-end gap-1 -mb-3">
            <p ref={saveStatusRef} tabIndex={-1} className={`text-xs rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${save.kind === "error" ? "text-red-800" : save.kind === "saved" ? "text-green-800" : "text-gray-700"}`}>
              {visibleSaveText(save)}
            </p>
            <p role="status" className="sr-only">{savedAnnouncement}</p>
            <div role="alert" className={saveError ? "text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2 flex items-center gap-3" : "sr-only"}>
              {saveError && (
                <>
                  <span>{saveError.text}</span>
                  {saveError.retry && (
                    <button
                      type="button"
                      onClick={() => { if (save.kind !== "saving") void saveNow() }}
                      onFocus={() => { retryFocusedRef.current = true }}
                      onBlur={() => { retryFocusedRef.current = false }}
                      aria-disabled={save.kind === "saving" || undefined}
                      className="font-medium underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                    >
                      Réessayer
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="event-title" className="block text-sm font-medium text-gray-700 mb-1">Titre<RequiredMark /></label>
          <input id="event-title" type="text" required maxLength={EVENT_TITLE_MAX} value={form.title} onChange={(e) => set("title", e.target.value)} className={inputCls} />
        </div>

        {!isEdit && (
          <EventKindRadios id="event-kind" legend={EVENT_KIND_TITLE} value={form.kind ?? "benevolat"} onChange={(kind) => setForm((f) => ({ ...f, kind }))} />
        )}

        <div>
          <label htmlFor="event-description" className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea id="event-description" rows={3} maxLength={MARKDOWN_TEXT_MAX} value={form.description} onChange={(e) => set("description", e.target.value)} className={`${inputCls} resize-none`} />
        </div>

        <div>
          <label htmlFor="event-location" className="block text-sm font-medium text-gray-700 mb-1">Lieu</label>
          <input id="event-location" type="text" maxLength={EVENT_LOCATION_MAX} value={form.location} onChange={(e) => set("location", e.target.value)} className={inputCls} />
        </div>

        <CoordinatesField
          id="event-coordinates"
          value={{ latitude: form.latitude, longitude: form.longitude }}
          onChange={(c) => setForm((f) => ({ ...f, latitude: c?.latitude ?? null, longitude: c?.longitude ?? null }))}
          hint="Les bénévoles auront un lien « Voir sur la carte » (OpenStreetMap) sur la page d'inscription, dans les emails et sur leur page « Mes inscriptions » ; les créneaux sans lieu propre l'utilisent aussi."
        />

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="event-start" className="block text-sm font-medium text-gray-700 mb-1">Date début<RequiredMark /></label>
            <input id="event-start" type="date" required value={form.startDate} aria-describedby={datesError ? "event-dates-error" : undefined} onChange={(e) => set("startDate", e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="event-end" className="block text-sm font-medium text-gray-700 mb-1">Date fin<RequiredMark /></label>
            <input id="event-end" type="date" required value={form.endDate} min={form.startDate || undefined} aria-describedby={datesError ? "event-dates-error" : undefined} onChange={(e) => set("endDate", e.target.value)} className={inputCls} />
          </div>
        </div>

        {/* Always mounted, filled on a refusal: announced more reliably than a node added full. */}
        <div role="alert" className={datesError ? "bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700" : "sr-only"} data-event-dates-workload="1">
          {datesError && (
            <div id="event-dates-error" className="space-y-1">
              <p>{datesError.message}</p>
              {datesError.lines.length > 0 && (
                <ul role="list" className="list-disc pl-5 space-y-0.5">
                  {datesError.lines.map((l) => <li key={l}>{l}</li>)}
                </ul>
              )}
              {datesError.workload && (
                <p>
                  <a href="#protection-charge" className="font-medium text-red-800 underline underline-offset-2 hover:text-red-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                    Voir la protection des pauses et de la charge
                  </a>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Spectacles — visible only once both dates are set */}
        {form.startDate && form.endDate && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-gray-700">Spectacles</h2>
            {!addingShow && (
              <button type="button" onClick={() => { setNewShow({ ...emptyShow, date: form.startDate }); setAddingShow(true) }} className="text-xs text-blue-600 hover:underline">
                + Ajouter
              </button>
            )}
          </div>

          {shows.length > 0 && (
            <div className="space-y-1.5 mb-3">
              {shows.map((show, i) =>
                editingIdx === i ? (
                  <div key={i} className="border border-blue-200 rounded-xl p-3 space-y-2.5 bg-blue-50/40">
                    <label htmlFor="edit-show-name" className="sr-only">Nom du spectacle</label>
                    <input
                      id="edit-show-name"
                      type="text"
                      maxLength={SHOW_NAME_MAX}
                      placeholder="Nom du spectacle"
                      value={editShow.name}
                      onChange={(e) => setEditShow((s) => ({ ...s, name: e.target.value }))}
                      className={inputCls}
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="edit-show-date" className="block text-xs text-gray-600 mb-1">Date</label>
                        <input id="edit-show-date" type="date" value={editShow.date} min={form.startDate} max={form.endDate} onChange={(e) => setEditShow((s) => ({ ...s, date: e.target.value }))} className={inputCls} />
                      </div>
                      <div>
                        <label htmlFor="edit-show-start" className="block text-xs text-gray-600 mb-1">Début</label>
                        <input id="edit-show-start" type="time" value={editShow.startTime} onChange={(e) => setEditShow((s) => ({ ...s, startTime: e.target.value }))} className={inputCls} />
                      </div>
                      <div>
                        <label htmlFor="edit-show-end" className="block text-xs text-gray-600 mb-1">Fin</label>
                        <input id="edit-show-end" type="time" value={editShow.endTime} onChange={(e) => setEditShow((s) => ({ ...s, endTime: e.target.value }))} className={inputCls} />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={confirmEditShow}
                        className="bg-blue-600 text-white text-sm px-3 py-1.5 rounded-lg hover:bg-blue-700 transition-colors">
                        Confirmer
                      </button>
                      <button type="button" onClick={() => setEditingIdx(null)}
                        className="text-sm text-gray-500 hover:text-gray-800 px-2">
                        Annuler
                      </button>
                    </div>
                  </div>
                ) : (
                  <div key={i} className="flex items-center gap-3 bg-indigo-50 border border-indigo-100 rounded-xl px-3 py-2">
                    <span className="text-xs text-indigo-800 font-mono whitespace-nowrap">
                      {show.date.split("-").reverse().join(".")} · {show.startTime}–{show.endTime}
                    </span>
                    <span className="flex-1 text-sm text-indigo-800 truncate">{show.name}</span>
                    <button type="button" onClick={() => startEditShow(i)} aria-label={`Modifier le spectacle ${show.name}`} className="min-w-6 min-h-6 text-indigo-700 hover:text-indigo-900 flex-shrink-0 text-xs"><span aria-hidden="true">✎</span></button>
                    <button type="button" onClick={() => removeShow(i)} aria-label={`Supprimer le spectacle ${show.name}`} className="min-w-6 min-h-6 text-indigo-700 hover:text-red-700 flex-shrink-0 text-xs"><span aria-hidden="true">✕</span></button>
                  </div>
                )
              )}
            </div>
          )}

          {shows.length === 0 && !addingShow && (
            <p className="text-xs text-gray-500 mb-2">Aucun spectacle configuré.</p>
          )}


          {addingShow && (
            <div className="border border-blue-200 rounded-xl p-3 space-y-2.5 bg-blue-50/40">
              <label htmlFor="new-show-name" className="sr-only">Nom du spectacle</label>
              <input
                id="new-show-name"
                type="text"
                maxLength={SHOW_NAME_MAX}
                placeholder="Nom du spectacle"
                value={newShow.name}
                onChange={(e) => setShow("name", e.target.value)}
                className={inputCls}
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="new-show-date" className="block text-xs text-gray-600 mb-1">Date</label>
                  <input id="new-show-date" type="date" value={newShow.date} min={form.startDate} max={form.endDate} onChange={(e) => setShow("date", e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="new-show-start" className="block text-xs text-gray-600 mb-1">Début</label>
                  <input id="new-show-start" type="time" value={newShow.startTime} onChange={(e) => setShow("startTime", e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="new-show-end" className="block text-xs text-gray-600 mb-1">Fin</label>
                  <input id="new-show-end" type="time" value={newShow.endTime} onChange={(e) => setShow("endTime", e.target.value)} className={inputCls} />
                </div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={addShow}
                  className="bg-blue-600 text-white text-sm px-3 py-1.5 rounded-lg hover:bg-blue-700 transition-colors">
                  Ajouter
                </button>
                <button type="button" onClick={() => { setAddingShow(false); setNewShow(emptyShow) }}
                  className="text-sm text-gray-500 hover:text-gray-800 px-2">
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>
        )}

        <div>
          <label htmlFor="event-public-instructions" className="block text-sm font-medium text-gray-700 mb-1">Instructions publiques</label>
          <textarea id="event-public-instructions" rows={2} maxLength={MARKDOWN_TEXT_MAX} value={form.publicInstructions} onChange={(e) => set("publicInstructions", e.target.value)}
            placeholder="Texte affiché aux bénévoles en haut de la page"
            className={`${inputCls} resize-none`} />
        </div>

        {/* Day-of contact (#560): the fallback of a shift without a contact, for registered volunteers only. */}
        <fieldset id="event-day-contact" aria-describedby="event-day-contact-hint">
          <legend className="text-sm font-medium text-gray-700 mb-1">Contact le jour J</legend>
          <p id="event-day-contact-hint" className="text-xs text-gray-600 mb-2">
            Facultatif. La personne que les bénévoles appellent sur place quand leur créneau n&apos;a pas de contact. Visible uniquement par les bénévoles confirmés (page « Mes inscriptions », rappels, planning individuel imprimé), jamais sur la page publique. Le contact d&apos;un créneau, s&apos;il est renseigné, passe avant.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="event-day-contact-name" className="block text-sm font-medium text-gray-700 mb-1">Nom</label>
              <input id="event-day-contact-name" type="text" maxLength={DAY_CONTACT_NAME_MAX} autoComplete="off" value={form.dayContactName} onChange={(e) => set("dayContactName", e.target.value)} placeholder="ex. Léa (coordination)" className={inputCls} />
            </div>
            <div>
              <label htmlFor="event-day-contact-phone" className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
              <input id="event-day-contact-phone" type="tel" aria-describedby="event-day-contact-hint" maxLength={DAY_CONTACT_PHONE_MAX} autoComplete="off" value={form.dayContactPhone} onChange={(e) => set("dayContactPhone", e.target.value)} placeholder="ex. 079 000 00 00" className={inputCls} />
            </div>
          </div>
        </fieldset>

        <div className="flex items-start gap-3">
          <input
            id="event-require-phone"
            type="checkbox"
            aria-describedby="event-require-phone-hint"
            checked={form.requirePhone}
            onChange={(e) => setForm((f) => ({ ...f, requirePhone: e.target.checked }))}
            className="mt-0.5 h-4 w-4"
          />
          <div>
            <label htmlFor="event-require-phone" className="text-sm font-medium text-gray-700">
              Téléphone obligatoire à l&apos;inscription
            </label>
            <p id="event-require-phone-hint" className="text-xs text-gray-500">
              Les bénévoles devront indiquer un numéro pour s&apos;inscrire via le formulaire public.
            </p>
          </div>
        </div>

        {/* Confirmation by email (#1253): off by default, for existing events too. */}
        <div id="event-email-confirmation-setting" className="flex items-start gap-3">
          <input
            id="event-email-confirmation"
            type="checkbox"
            aria-describedby="event-email-confirmation-hint"
            checked={form.requireEmailConfirmation}
            onChange={(e) => setForm((f) => ({ ...f, requireEmailConfirmation: e.target.checked }))}
            className="mt-0.5 h-4 w-4"
          />
          <div>
            <label htmlFor="event-email-confirmation" className="text-sm font-medium text-gray-700">
              Confirmer l&apos;adresse email avant l&apos;inscription
            </label>
            <p id="event-email-confirmation-hint" className="text-xs text-gray-600">
              Un bénévole qui s&apos;inscrit depuis la page publique sans son lien personnel reçoit un email et doit cliquer sur « Confirmer mon inscription ». Ses places restent réservées 24 heures au plus, jamais au-delà du début de son premier créneau.
            </p>
          </div>
        </div>

        {/* Shift roster between volunteers (#1068): enables the volunteers' own opt-in, never shows anyone by itself. */}
        <div id="event-shift-roster-setting" className="flex items-start gap-3">
          <input
            id="event-shift-roster"
            type="checkbox"
            aria-describedby={form.shiftRosterEnabled ? "event-shift-roster-hint event-shift-roster-reminder" : "event-shift-roster-hint"}
            checked={form.shiftRosterEnabled}
            onChange={(e) => setForm((f) => ({ ...f, shiftRosterEnabled: e.target.checked }))}
            className="mt-0.5 h-4 w-4"
          />
          <div>
            <label htmlFor="event-shift-roster" className="text-sm font-medium text-gray-700">{ROSTER_SETTING_LABEL}</label>
            <p id="event-shift-roster-hint" className="text-xs text-gray-600">{ROSTER_SETTING_HINT}</p>
            {/* The organiser's duty to inform, once on: a polite status, so that ticking the box says it. */}
            <p id="event-shift-roster-reminder" role="status" className={form.shiftRosterEnabled ? "mt-1 text-xs text-gray-800" : "sr-only"}>{form.shiftRosterEnabled ? ROSTER_ENABLE_REMINDER : ""}</p>
            {/* The details are in the guide; outside the texts the box's description reads. */}
            <p className="text-xs"><DocMoreLink href={ROSTER_DOC_LINKS.setting} about={ROSTER_DOC_TOPIC} /></p>
          </div>
        </div>


        {/* Volunteer self-cancellation (#946): until the start by default, or an earlier deadline. */}
        <fieldset id="event-cancel-deadline" aria-describedby="event-cancel-deadline-hint">
          <legend className="text-sm font-medium text-gray-700 mb-1">Annulation par le bénévole</legend>
          <p id="event-cancel-deadline-hint" className="text-xs text-gray-600 mb-2">
            Jusqu&apos;à quand un bénévole confirmé peut annuler lui-même son créneau, depuis son lien personnel. Passé ce moment, il voit les personnes à prévenir au lieu du bouton d&apos;annulation. Vous pouvez toujours retirer quelqu&apos;un vous-même.
          </p>
          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <input
                id="event-cancel-start"
                type="radio"
                name="event-cancel-deadline"
                checked={form.cancelDeadline.mode === "start"}
                onChange={() => setCancelDeadline({ mode: "start" })}
                className="mt-0.5 h-4 w-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              />
              <label htmlFor="event-cancel-start" className="text-sm text-gray-700">Jusqu&apos;au début du créneau</label>
            </div>
            <div className="flex items-start gap-2">
              <input
                id="event-cancel-before"
                type="radio"
                name="event-cancel-deadline"
                checked={form.cancelDeadline.mode === "before"}
                onChange={() => setCancelDeadline({ mode: "before" })}
                className="mt-0.5 h-4 w-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              />
              <label htmlFor="event-cancel-before" className="text-sm text-gray-700">Plus tôt : un délai avant le début de chaque créneau</label>
            </div>
          </div>
          {form.cancelDeadline.mode === "before" && (
            <div className="mt-3 pl-6">
              <div className="grid grid-cols-2 gap-3 max-w-xs">
                <div>
                  <label htmlFor="event-cancel-days" className="block text-sm font-medium text-gray-700 mb-1">Jours</label>
                  <input
                    id="event-cancel-days"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    value={form.cancelDeadline.days}
                    onChange={(e) => setCancelDeadline({ days: e.target.value })}
                    aria-invalid={cancelErrors.days || cancelErrors.total ? true : undefined}
                    aria-describedby={[cancelErrors.days && "event-cancel-days-error", cancelErrors.total && "event-cancel-total-error", "event-cancel-zone"].filter(Boolean).join(" ")}
                    className={`${inputCls}${cancelErrors.days || cancelErrors.total ? " !border-red-600" : ""}`}
                  />
                  {/* Always mounted: an error that appears while typing is voiced (polite). */}
                  <div aria-live="polite">{cancelErrors.days && <p id="event-cancel-days-error" className="text-xs text-red-700 mt-1">{cancelErrors.days}</p>}</div>
                </div>
                <div>
                  <label htmlFor="event-cancel-hours" className="block text-sm font-medium text-gray-700 mb-1">Heures</label>
                  <input
                    id="event-cancel-hours"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    value={form.cancelDeadline.hours}
                    onChange={(e) => setCancelDeadline({ hours: e.target.value })}
                    aria-invalid={cancelErrors.hours || cancelErrors.total ? true : undefined}
                    aria-describedby={[cancelErrors.hours && "event-cancel-hours-error", cancelErrors.total && "event-cancel-total-error", "event-cancel-zone"].filter(Boolean).join(" ")}
                    className={`${inputCls}${cancelErrors.hours || cancelErrors.total ? " !border-red-600" : ""}`}
                  />
                  <div aria-live="polite">{cancelErrors.hours && <p id="event-cancel-hours-error" className="text-xs text-red-700 mt-1">{cancelErrors.hours}</p>}</div>
                </div>
              </div>
              <div aria-live="polite">{cancelErrors.total && <p id="event-cancel-total-error" className="text-xs text-red-700 mt-1">{cancelErrors.total}</p>}</div>
              <p id="event-cancel-zone" className="text-xs text-gray-600 mt-1">
                Avant le début de chaque créneau, à l&apos;heure du fuseau de l&apos;organisation ({timeZone}). Ne concerne que les places confirmées : une personne en liste d&apos;attente ou en attente de validation peut se retirer jusqu&apos;au début du créneau.
              </p>
            </div>
          )}
        </fieldset>

        <div>
          <label htmlFor="event-confirmation-message" className="block text-sm font-medium text-gray-700 mb-1">Message de confirmation</label>
          <textarea id="event-confirmation-message" maxLength={MARKDOWN_TEXT_MAX} aria-describedby="event-confirmation-message-hint" rows={2} value={form.confirmationMessage} onChange={(e) => set("confirmationMessage", e.target.value)}
            className={`${inputCls} resize-none`} />
          <p id="event-confirmation-message-hint" className="text-xs text-gray-500 mt-1">{"Supporte le **gras**, les listes (- item) et les liens [texte](url). Variables : {prénom}, et pour le premier créneau de la personne : {créneau}, {date}, {heure}."}</p>
        </div>

        <div>
          <label htmlFor="event-reminder-message" className="block text-sm font-medium text-gray-700 mb-1">
            Message de rappel <span className="text-gray-500 font-normal">(envoyé manuellement avant l&apos;événement)</span>
          </label>
          <textarea id="event-reminder-message" rows={3} value={form.reminderMessage} onChange={(e) => set("reminderMessage", e.target.value)}
            placeholder="Consignes vestimentaires, point de RDV, accès, parking…"
            className={`${inputCls} resize-none`} />
        </div>

        {isEdit && (
          <div id="event-reminders" className="flex items-start gap-2">
            <input
              id="event-reminders-enabled"
              type="checkbox"
              aria-describedby="event-reminders-hint"
              checked={form.remindersEnabled}
              onChange={(e) => setForm((f) => ({ ...f, remindersEnabled: e.target.checked }))}
              className="mt-1 h-4 w-4 rounded border-gray-500 text-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            />
            <div>
              <label htmlFor="event-reminders-enabled" className="text-sm font-medium text-gray-700">Rappels automatiques</label>
              <p id="event-reminders-hint" className="text-xs text-gray-600 mt-0.5">
                Les bénévoles reçoivent les rappels J-2, J-1 et du jour avant leurs créneaux. Les rappels désactivés dans « Paramètres des emails » ne partent pas.
              </p>
            </div>
          </div>
        )}

        {isEdit && hasRepeatedShifts && (
          <div>
            <label htmlFor="event-series-reminders" className="block text-sm font-medium text-gray-700 mb-1">Rappels des dates d&apos;une série</label>
            {/* Kept in place while the reminders are off, so the setting stays found (#1933). */}
            <select
              id="event-series-reminders"
              aria-describedby={seriesEveWarning && form.remindersEnabled ? "event-series-reminders-hint event-series-reminders-warning" : "event-series-reminders-hint"}
              disabled={!form.remindersEnabled}
              value={form.seriesReminderDefault}
              onChange={(e) => set("seriesReminderDefault", SERIES_REMINDER_CHOICES.find((c) => c === e.target.value) ?? "none")}
              className={`${inputCls} disabled:bg-gray-100 disabled:text-gray-600`}
            >
              <option value="none">Aucun rappel par date</option>
              <option value="eve">Un rappel la veille de chaque date</option>
              <option value="monthly">Un récapitulatif chaque mois</option>
            </select>
            <p id="event-series-reminders-hint" className="text-xs text-gray-600 mt-1">
              {form.remindersEnabled
                ? SERIES_DEFAULT_HINT
                : "Sans effet tant que les rappels automatiques sont coupés pour cet événement."}
            </p>
            {/* Its own paragraph, in the description too; the status line voices it when the choice
                changes on the select, which a screen reader would not re-read (#1933). */}
            {form.remindersEnabled && seriesEveWarning && (
              <p id="event-series-reminders-warning" className="text-xs text-gray-700 mt-1"><strong>Attention :</strong> {seriesEveWarning}</p>
            )}
            <p role="status" className="sr-only">{form.remindersEnabled && seriesEveWarning ? `Attention : ${seriesEveWarning}` : ""}</p>
          </div>
        )}

        {isEdit && (
          <div>
            <label htmlFor="event-minimum-alert" className="block text-sm font-medium text-gray-700 mb-1">Alerte sous le minimum</label>
            <select
              id="event-minimum-alert"
              aria-describedby="event-minimum-alert-hint"
              value={minimumAlertValue(form.minimumAlertDays)}
              onChange={(e) => setForm((f) => ({ ...f, minimumAlertDays: minimumAlertDaysFrom(e.target.value) }))}
              className={inputCls}
            >
              {MINIMUM_ALERT_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            <p id="event-minimum-alert-hint" className="text-xs text-gray-600 mt-1">
              Un email aux organisateurs quand un créneau n&apos;a pas encore son minimum d&apos;inscriptions confirmées. Il ne concerne que les créneaux ouverts où vous avez indiqué un minimum. Les bénévoles ne reçoivent rien.
            </p>
          </div>
        )}

        {isEdit && volunteering && (
          <div className="flex items-start gap-2">
            <input
              id="event-team-notes"
              type="checkbox"
              aria-describedby="event-team-notes-hint"
              checked={form.teamNotesEnabled}
              onChange={(e) => setForm((f) => ({ ...f, teamNotesEnabled: e.target.checked }))}
              className="mt-0.5 h-4 w-4"
            />
            <div>
              <label htmlFor="event-team-notes" className="text-sm font-medium text-gray-700">{TEAM_NOTES_SETTING_LABEL}</label>
              <p id="event-team-notes-hint" className="text-xs text-gray-600">{TEAM_NOTES_SETTING_HINT}</p>
            </div>
          </div>
        )}

        {isEdit && volunteering && (
          <div className="flex items-start gap-2">
            <input
              id="event-replacement-calls"
              type="checkbox"
              aria-describedby="event-replacement-calls-hint"
              checked={form.replacementCallsEnabled}
              onChange={(e) => setForm((f) => ({ ...f, replacementCallsEnabled: e.target.checked }))}
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <div>
              <label htmlFor="event-replacement-calls" className="text-sm font-medium text-gray-700">{REPLACEMENT_SETTING_LABEL}</label>
              <p id="event-replacement-calls-hint" className="text-xs text-gray-600">{REPLACEMENT_SETTING_HINT}</p>
            </div>
          </div>
        )}

        {isEdit ? (
          <fieldset>
            <legend className="text-sm font-medium text-gray-700 mb-2">Visibilité</legend>
            <label htmlFor="event-status" className="block text-sm font-medium text-gray-700 mb-1">Statut</label>
            <select id="event-status" aria-describedby="event-status-hint" value={form.publicStatus} onChange={(e) => set("publicStatus", e.target.value)} className={inputCls}>
              <option value="draft">Brouillon (non visible)</option>
              <option value="published">Publié (visible)</option>
              <option value="archived">Archivé</option>
            </select>
            <p id="event-status-hint" className="text-xs text-gray-600 mt-1">Un événement ne peut être publié qu&apos;avec au moins un créneau.</p>
            <div className="mt-3 flex items-start gap-2">
              <input
                id="event-listed"
                type="checkbox"
                checked={form.isListed}
                aria-describedby={form.publicStatus === "published" && !form.isListed ? "event-listed-help event-listed-warning" : "event-listed-help"}
                onChange={(e) => setForm((f) => ({ ...f, isListed: e.target.checked }))}
                className="mt-1 h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500"
              />
              <div>
                <label htmlFor="event-listed" className="text-sm font-medium text-gray-700">{LISTED_FIELD_LABEL}</label>
                <p id="event-listed-help" className="text-xs text-gray-600 mt-0.5">{LISTED_FIELD_HELP}</p>
                {form.publicStatus === "published" && !form.isListed && (
                  <p id="event-listed-warning" role="status" className="text-xs text-amber-900 mt-1"><strong>{visibilityLabel(form)}.</strong> {UNLISTED_HINT}</p>
                )}
              </div>
            </div>
          </fieldset>
        ) : null}

        {isEdit && (
          <fieldset aria-describedby="event-registrations-hint">
            <legend className="text-sm font-medium text-gray-700 mb-1">Inscriptions</legend>
            <p id="event-registrations-hint" className="text-xs text-gray-600 mb-2">
              Indépendantes de la publication : un événement publié reste visible même quand ses inscriptions sont fermées. Vous pouvez toujours ajouter des bénévoles vous-même, et les liens personnels restent valables.
            </p>
            <div className="flex items-start gap-2">
              <input
                id="event-registrations-open"
                type="checkbox"
                aria-describedby="event-registrations-hint event-registrations-zone"
                checked={form.registrationsOpen}
                onChange={(e) => setForm((f) => ({ ...f, registrationsOpen: e.target.checked }))}
                className="mt-1 h-4 w-4 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500"
              />
              <label htmlFor="event-registrations-open" className="text-sm font-medium text-gray-700">Inscriptions ouvertes</label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 mt-3">
              <div>
                <label htmlFor="event-registrations-opens" className="block text-sm font-medium text-gray-700 mb-1">Ouverture programmée (facultatif)</label>
                <input id="event-registrations-opens" type="datetime-local" value={form.registrationOpensAt} onChange={(e) => set("registrationOpensAt", e.target.value)} aria-describedby="event-registrations-zone" className={inputCls} />
              </div>
              <div>
                <label htmlFor="event-registrations-closes" className="block text-sm font-medium text-gray-700 mb-1">Fermeture programmée (facultatif)</label>
                <input id="event-registrations-closes" type="datetime-local" value={form.registrationClosesAt} onChange={(e) => set("registrationClosesAt", e.target.value)} aria-invalid={windowOrderBad || undefined} aria-describedby={windowOrderBad ? "event-registrations-order event-registrations-zone" : "event-registrations-zone"} className={inputCls} />
                {windowOrderBad && <p id="event-registrations-order" className="text-xs text-red-700 mt-1">{WINDOW_ORDER_ERROR}</p>}
              </div>
            </div>
            <p id="event-registrations-zone" className="text-xs text-gray-600 mt-1">Heures du fuseau de l&apos;organisation ({timeZone}). La case « Inscriptions ouvertes » doit être cochée pour qu&apos;une ouverture programmée prenne effet.</p>

            <OpenWeeksFields className="mt-4" value={form.openWeeks} onChange={(openWeeks) => setForm((f) => ({ ...f, openWeeks }))} timeZone={timeZone} />
          </fieldset>
        )}

        {/* Overlapping shifts for the whole event (#1467): off by default, one button, a dialog
            before turning it on, and an amber note while it is on. */}
        <fieldset id="event-overlaps">
          <legend className="text-sm font-medium text-gray-700 mb-1">Créneaux qui se chevauchent</legend>
          <p className="text-sm text-gray-800">Chevauchements : {form.overlapsAllowed ? "autorisés" : "non autorisés"}</p>
          <p id="event-overlaps-help" className="text-xs text-gray-600 mt-1">
            Sans cette option, une personne ne peut pas s&apos;inscrire à deux créneaux aux mêmes heures, sauf si un des deux postes est cumulable.
          </p>
          <button
            ref={overlapsButtonRef}
            id="event-overlaps-button"
            type="button"
            aria-describedby={form.overlapsAllowed ? "event-overlaps-help event-overlaps-note" : overlapsTurnedOff ? "event-overlaps-help event-overlaps-kept" : "event-overlaps-help"}
            onClick={() => {
              if (!form.overlapsAllowed) { setOverlapsDialogOpen(true); return }
              setForm((f) => ({ ...f, overlapsAllowed: false }))
              setOverlapsTurnedOff(true)
              announce(setSavedAnnouncement, "Chevauchements : non autorisés.")
            }}
            className="mt-2 min-h-11 rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {form.overlapsAllowed ? "Ne plus autoriser les chevauchements" : "Autoriser les chevauchements…"}
          </button>
          {form.overlapsAllowed && (
            <p id="event-overlaps-note" className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 forced-colors:border-[CanvasText]">
              <strong className="font-semibold">Attention :</strong> Les chevauchements ne sont plus vérifiés pour cet événement. Les inscriptions qui se chevauchent sont signalées dans la liste des inscriptions.
            </p>
          )}
          {/* Only after turning it off here: on an event that never allowed overlaps it would raise a question nobody asked. */}
          {!form.overlapsAllowed && overlapsTurnedOff && (
            <p id="event-overlaps-kept" className="mt-2 text-xs text-gray-600">Les inscriptions existantes qui se chevauchent sont conservées.</p>
          )}
        </fieldset>

        {isEdit ? null : (
          <p className="text-sm text-gray-700">L&apos;événement est créé en brouillon : les créneaux viennent ensuite, la publication à la fin.</p>
        )}

        {/* Default view of the shifts (#1407): the event's setting, under each visitor's own
            choice. A native radio group, like the cancellation deadline's. */}
        <fieldset id="event-public-shift-view" aria-describedby="event-public-shift-view-hint">
          <legend className="text-sm font-medium text-gray-700 mb-1">Affichage des créneaux par défaut</legend>
          <p id="event-public-shift-view-hint" className="text-xs text-gray-600 mb-2">
            Automatique : la frise sur un grand écran, et sur un téléphone quand elle y reste lisible ; sinon la liste. Toujours la liste pour des permanences sur 28 jours ou plus. Frise : sur un téléphone, il faut parfois la faire défiler sur le côté. Chaque visiteur peut changer d&apos;affichage, et son choix est gardé.
          </p>
          <div className="space-y-1">
            {SHIFT_VIEW_SETTINGS.map((setting) => (
              <label key={setting} className="flex min-h-11 items-center gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="event-public-shift-view"
                  value={setting}
                  checked={form.publicShiftView === setting}
                  onChange={() => setForm((f) => ({ ...f, publicShiftView: setting }))}
                  className="h-4 w-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                />
                {setting === "auto" ? "Automatique" : setting === "frise" ? "Frise" : "Liste"}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset aria-describedby="event-accent-hint">
          <legend className="text-sm font-medium text-gray-700 mb-1">Couleur de la page d&apos;inscription</legend>
          <p id="event-accent-hint" className="text-xs text-gray-600 mb-2">Une couleur de la palette derrière le titre de la page d&apos;inscription (le texte reste lisible). Sans couleur, l&apos;en-tête reste blanc.</p>
          <div className="flex flex-wrap gap-2">
            {/* The radio covers its pill (screen-reader cursor and hit area match); the selected
                state is a border, a check mark in currentColor and a weight change, so it survives
                forced-colours mode. */}
            <AccentPill selected={form.accentColorKey === null} onSelect={() => setForm((f) => ({ ...f, accentColorKey: null }))} value="">
              <span aria-hidden="true" className="w-4 h-4 rounded-full border border-gray-400 bg-white forced-colors:border-[CanvasText]" />
              Aucune<span className="sr-only"> (en-tête blanc)</span>
            </AccentPill>
            {ACCENT_KEYS.map((key) => {
              const a = eventAccent(key)!
              return (
                <AccentPill key={key} value={key} selected={form.accentColorKey === key} onSelect={() => setForm((f) => ({ ...f, accentColorKey: key }))}>
                  <span aria-hidden="true" className={`w-4 h-4 rounded-full ${a.swatch} forced-colors:border forced-colors:border-[CanvasText]`} />
                  {a.label}
                </AccentPill>
              )
            })}
          </div>
          {form.accentColorKey && eventAccent(form.accentColorKey) && (
            <div aria-hidden="true" className={`mt-3 rounded-xl px-4 py-3 ${eventAccent(form.accentColorKey)!.band}`}>
              <p className={`text-xs font-medium ${eventAccent(form.accentColorKey)!.soft}`}>Aperçu de l&apos;en-tête</p>
              <p className="text-lg font-bold">{form.title || "Titre de l'événement"}</p>
            </div>
          )}
        </fieldset>


        {error && <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</div>}

        {/* Editing saves as you go, and the event's header leads everywhere else: no button here. */}
        {!isEdit && (
          <div className="flex gap-3 pt-2">
            <button type="submit" disabled={saving}
              className="bg-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50">
              {saving ? "Création…" : "Créer l'événement"}
            </button>
            <button type="button" onClick={() => router.back()} className="text-gray-500 px-4 py-2.5 text-sm hover:text-gray-800">
              <span aria-hidden="true">← </span>Retour
            </button>
          </div>
        )}

      </form>
      {overlapsDialogOpen && (
        <ConfirmActionModal
          recap={OVERLAPS_ALLOW_RECAP}
          busy={false}
          onConfirm={() => {
            setOverlapsDialogOpen(false)
            setForm((f) => ({ ...f, overlapsAllowed: true }))
            announce(setSavedAnnouncement, "Chevauchements : autorisés.")
          }}
          onCancel={() => setOverlapsDialogOpen(false)}
        />
      )}
    </>
  )
}

/** One option of the accent colour picker: a pill whose native radio covers it. */
function AccentPill({ value, selected, onSelect, children }: { value: string; selected: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <label
      className={`relative inline-flex items-center gap-2 text-sm border rounded-full px-3 py-1.5 cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-600 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-600 ${
        selected ? "border-gray-900 bg-gray-100 font-medium shadow-[inset_0_0_0_1px_#101828]" : "border-gray-500 hover:border-gray-700"
      }`}
    >
      <input type="radio" name="event-accent" value={value} checked={selected} onChange={onSelect} className="absolute inset-0 h-full w-full appearance-none opacity-0 cursor-pointer rounded-full" />
      {children}
      <svg aria-hidden="true" viewBox="0 0 16 16" className={`w-4 h-4 shrink-0 ${selected ? "" : "invisible"}`} fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8.5l3 3 7-7" /></svg>
    </label>
  )
}
