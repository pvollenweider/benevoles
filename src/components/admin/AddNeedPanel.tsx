"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * « Ajouter un besoin » on « Jour J » (#1304): the need in one short form, then « Prévenir » with
 * the existing « Chercher des bénévoles » list for the shift just created. Two separate actions:
 * the shift exists before anything is sent, so a failed or retried send never creates another one.
 */

import { useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { toMin } from "@/lib/gantt-utils"
import { isValidClock } from "@/lib/shift-time"
import { normalizeTime } from "@/lib/shifts-admin"
import { fmtHour } from "@/lib/registrations-list"
import { canCheckMissingNeed, defaultNeedWindow, hasNewMatchingNeed, needAlreadyOver, needDayChoices, needDayName, needSendBlockedText, NEED_CAPACITY_DEFAULT, NEED_OVER_ERROR, type NeedDayChoice, type NeedDetails } from "@/lib/day-of-need"
import { shiftName, type DayOfBoard, type DayOfShift } from "@/lib/day-of"
import { isFocusDropped } from "@/lib/focus-return"
import { registrationState, type RegistrationWindow } from "@/lib/registration-window"
import type { OpenShift } from "@/lib/open-shifts"
import OpenShiftsFinder from "./OpenShiftsFinder"

type CreatedShift = {
  id: string
  roleName: string
  label: string
  startTime: string
  endTime: string
  capacity: number
  assignedOnly?: boolean
  sectorId: string | null
}

type Context = {
  shift: OpenShift
  shifts: OpenShift[]
  eventShifts: {
    id: string; roleName: string; label: string; date: string | Date
    startTime: string; endTime: string; overlapAllowed?: boolean
  }[]
  members: {
    id: string; firstName: string; lastName: string; hasEmail: boolean; active: boolean; tags: string[]
    availabilityPeriods?: string[] | null; availabilityNote?: string | null; birthDate?: string | null
  }[]
  registrations: { volunteerId: string; shiftId: string; status: string }[]
  invites: { volunteerId: string; declined: boolean }[]
  declines: { volunteerId: string; shiftId: string; declinedAt: string }[]
  /** #1923; absent from an older payload. */
  absences?: { volunteerId: string; fromDay: string; untilDay: string }[]
  tags: string[]
}

type Props = {
  eventId: string
  /** "YYYY-MM-DD" in the organisation's zone. */
  today: string
  timeZone: string
  event: RegistrationWindow
  /** The event allows overlapping shifts (#1467): the finder offers them. */
  eventOverlapsAllowed?: boolean
  /** The event's first and last days: « Demain » is offered only within them (#1599). */
  eventDays?: { start: string; end: string }
  /** The event's existing postes, offered in the field. */
  roles: string[]
  board: DayOfBoard
  sectorFiltered?: boolean
  /** Resolves with a fresh board once the parent applies the read, or undefined if it cannot. */
  reloadBoard: () => Promise<DayOfBoard | undefined>
  /** A new need on the board: inserted at once, announced, and the visible notice returned. */
  onCreated: (shift: DayOfShift, sectorId: string | null) => string
  /** Says a step in the board's one live region (a second region would compete with it). */
  announce: (text: string) => void
}

const linkClass =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

const fieldClass = "input w-full min-h-11"

const people = (n: number) => `${n} personne${n > 1 ? "s" : ""}`

type NeedVerification = { need: NeedDetails; previousBoard: DayOfBoard }

// A 2xx whose body is empty or unreadable parses to {} (or null): it carries no shift to show.
function hasCreatedShift(data: unknown): boolean {
  if (!data || typeof data !== "object") return false
  const d = data as Record<string, unknown>
  return (
    typeof d.id === "string" &&
    typeof d.roleName === "string" &&
    typeof d.label === "string" &&
    typeof d.startTime === "string" &&
    typeof d.endTime === "string" &&
    typeof d.capacity === "number"
  )
}

export default function AddNeedPanel({ eventId, today, timeZone, event, eventOverlapsAllowed = false, eventDays, roles, board, sectorFiltered = false, reloadBoard, onCreated, announce }: Props) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<"need" | "notify">("need")
  const [roleName, setRoleName] = useState("")
  const [startTime, setStartTime] = useState("")
  const [endTime, setEndTime] = useState("")
  const [capacity, setCapacity] = useState(String(NEED_CAPACITY_DEFAULT))
  const [locationDetails, setLocationDetails] = useState("")
  const [day, setDay] = useState(today)
  const [choices, setChoices] = useState<NeedDayChoice[]>(() => needDayChoices(today, eventDays ?? null))
  // « Ce créneau est déjà terminé » (#1599): set by a refused save, cleared when the day or a time changes.
  const [over, setOver] = useState(false)
  const [saving, setSaving] = useState(false)
  const [verification, setVerification] = useState<NeedVerification | "shifts" | null>(null)
  const [attempted, setAttempted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<CreatedShift | null>(null)
  const [context, setContext] = useState<Context | null>(null)
  const [loadingContext, setLoadingContext] = useState(false)
  const [contextError, setContextError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ sent: number; pushRequested?: boolean; pushDevices?: number } | null>(null)
  const [createdNotice, setCreatedNotice] = useState("")
  const triggerRef = useRef<HTMLButtonElement>(null)
  const roleRef = useRef<HTMLInputElement>(null)
  const startRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLInputElement>(null)
  const capacityRef = useRef<HTMLInputElement>(null)
  const shiftsLinkRef = useRef<HTMLAnchorElement>(null)
  const stepHeadingRef = useRef<HTMLHeadingElement>(null)

  const blocked = needSendBlockedText(event, new Date(), timeZone)
  const problems = {
    roleName: !roleName.trim(),
    startTime: !isValidClock(startTime),
    endTime: !isValidClock(endTime),
    sameTime: isValidClock(startTime) && isValidClock(endTime) && startTime === endTime,
    capacity: !(Number.isInteger(Number(capacity)) && Number(capacity) >= 1),
  }
  const invalid = {
    roleName: attempted && problems.roleName,
    startTime: attempted && problems.startTime,
    endTime: attempted && problems.endTime,
    sameTime: attempted && problems.sameTime,
    capacity: attempted && problems.capacity,
  }
  const invalidFields = Object.values(problems).some(Boolean)

  // The « Créneaux » link replaces the submit button, which had focus. Moved after the commit that
  // removes the button: a frame callback can run before React commits on a slow device, while the
  // button is still focused, and the focus would then fall to the page.
  useEffect(() => {
    if (verification === "shifts" && isFocusDropped(document.activeElement)) shiftsLinkRef.current?.focus()
  }, [verification])

  function openForm() {
    setOpen(true)
    announce("Ajouter un besoin. Étape 1 sur 2 : le besoin.")
    requestAnimationFrame(() => roleRef.current?.focus())
    if (verification) return
    const next = defaultNeedWindow(new Date(), timeZone)
    setStep("need")
    setRoleName("")
    setStartTime(next.startTime)
    setEndTime(next.endTime)
    setCapacity(String(NEED_CAPACITY_DEFAULT))
    setLocationDetails("")
    // The day as of now, not as of the page's load: past midnight, « Aujourd'hui » is the new day.
    const days = needDayChoices(next.date, eventDays ?? null)
    setChoices(days)
    setDay(days[0].date)
    setOver(false)
    setAttempted(false)
    setError(null)
    setCreated(null)
    setContext(null)
    setContextError(null)
    setSent(null)
    setCreatedNotice("")
  }

  function close(message = "Ajout d'un besoin fermé.") {
    setOpen(false)
    announce(message)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  async function loadContext(shiftId: string) {
    setLoadingContext(true)
    setContextError(null)
    try {
      const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/open-shifts?shift=${encodeURIComponent(shiftId)}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setContextError(typeof data?.error === "string" ? data.error : "La liste des bénévoles n'a pas pu être chargée.")
        return
      }
      setContext(data as Context)
    } catch {
      setContextError("La liste des bénévoles n'a pas pu être chargée. Vérifiez votre connexion, puis réessayez.")
    } finally {
      setLoadingContext(false)
    }
  }

  async function verifyNeed(attempt: NeedVerification) {
    setSaving(true)
    setVerification(attempt)
    setError("Le créneau a peut-être été créé. Nous vérifions le tableau.")
    try {
      const checkedAt = new Date()
      const freshBoard = await reloadBoard().catch(() => undefined)
      if (!freshBoard) {
        setError("Le créneau a peut-être été créé. Le tableau n’a pas pu être vérifié. Vérifiez votre connexion, puis vérifiez le tableau.")
        return
      }
      if (hasNewMatchingNeed(attempt.need, attempt.previousBoard, freshBoard)) {
        const message = "Le créneau est affiché sur le tableau."
        setVerification(null)
        setError(null)
        setCreatedNotice(message)
        close(message)
        return
      }
      if (!canCheckMissingNeed(attempt.need, { board: freshBoard, sectorFiltered, checkedAt, timeZone })) {
        setVerification("shifts")
        setError(null)
        return
      }
      setVerification(null)
      setError("Aucun nouveau créneau correspondant ne figure sur le tableau. Vous pouvez réessayer.")
    } finally {
      setSaving(false)
    }
  }

  async function createNeed() {
    if (saving || verification === "shifts") return
    if (verification) {
      await verifyNeed(verification)
      return
    }
    if (invalidFields) {
      setAttempted(true)
      setError(null)
      requestAnimationFrame(() => {
        if (!roleName.trim()) roleRef.current?.focus()
        else if (!isValidClock(startTime)) startRef.current?.focus()
        else if (!isValidClock(endTime) || startTime === endTime) endRef.current?.focus()
        else capacityRef.current?.focus()
      })
      return
    }
    if (needAlreadyOver({ date: day, startTime, endTime }, new Date(), timeZone)) {
      setOver(true)
      setError(null)
      // Début carries the sentence (aria-describedby); the day choice is one step back.
      requestAnimationFrame(() => startRef.current?.focus())
      return
    }
    setSaving(true)
    setError(null)
    const need: NeedDetails = {
      roleName: roleName.trim(),
      label: roleName.trim(),
      date: day,
      startTime,
      endTime,
      capacity: Number(capacity),
    }
    try {
      const res = await fetch("/api/admin/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId,
          ...need,
          waitlistEnabled: false,
          ...(locationDetails.trim() ? { locationDetails: locationDetails.trim() } : {}),
        }),
      }).catch(() => null)
      if (!res) {
        await verifyNeed({ need, previousBoard: board })
        return
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data?.error === "string" ? data.error : "Le créneau n'a pas pu être ajouté.")
        return
      }
      if (!hasCreatedShift(data)) {
        await verifyNeed({ need, previousBoard: board })
        return
      }
      const shift: CreatedShift = {
        id: data.id,
        roleName: data.roleName,
        label: data.label,
        startTime: data.startTime,
        endTime: data.endTime,
        capacity: data.capacity,
        assignedOnly: !!data.assignedOnly,
        sectorId: typeof data.sectorId === "string" ? data.sectorId : null,
      }
      const dayShift: DayOfShift = {
        id: shift.id,
        roleName: shift.roleName,
        label: shift.label,
        date: day,
        startTime: shift.startTime,
        endTime: shift.endTime,
        capacity: shift.capacity,
        contactName: null,
        contactPhone: null,
        people: [],
      }
      setCreated(shift)
      setStep("notify")
      announce("Étape 1 terminée : le créneau est ajouté. Étape 2 sur 2 : prévenir les bénévoles.")
      setCreatedNotice(onCreated(dayShift, shift.sectorId))
      requestAnimationFrame(() => stepHeadingRef.current?.focus())
      if (!shift.assignedOnly && registrationState(event, new Date()).open) await loadContext(shift.id)
    } finally {
      setSaving(false)
    }
  }

  const shiftLine = created
    ? `${shiftName(created)}, ${day !== choices[0]?.date ? `demain ${needDayName(day)}, ` : ""}de ${fmtHour(created.startTime)} à ${fmtHour(created.endTime)}${toMin(created.endTime) <= toMin(created.startTime) ? " le lendemain" : ""}`
    : ""
  const submitLabel = verification
    ? (saving ? "Vérification…" : "Vérifier le tableau")
    : (saving ? "Ajout…" : "Ajouter le créneau")

  return (
    <section aria-labelledby={`${id}-title`} className="bg-white rounded-2xl border border-blue-200 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id={`${id}-title`} className="text-base font-semibold text-gray-900">Ajouter un besoin</h2>
          <p className="text-sm text-gray-700">Un créneau de plus, tout de suite, puis les bénévoles à prévenir.</p>
        </div>
        {!open && (
          <button
            ref={triggerRef}
            type="button"
            onClick={openForm}
            className="min-h-11 px-4 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Ajouter un besoin
          </button>
        )}
      </div>

      {!open && createdNotice && !created && <p className="text-sm text-gray-800">{createdNotice}</p>}
      {open && step === "need" && (
        <div role="group" aria-labelledby={`${id}-need`} className="space-y-4 border-t border-gray-200 pt-4">
          <h3 id={`${id}-need`} className="text-sm font-semibold text-gray-900">Étape 1 sur 2 : le besoin</h3>
          <div>
            <label htmlFor={`${id}-role`} className="block text-sm font-medium text-gray-700 mb-1">Poste <span aria-hidden="true">*</span></label>
            <input
              ref={roleRef}
              id={`${id}-role`}
              type="text"
              list={`${id}-roles`}
              readOnly={!!verification}
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              required
              aria-invalid={invalid.roleName || undefined}
              aria-describedby={invalid.roleName ? `${id}-role-error` : undefined}
              className={`${fieldClass} ${invalid.roleName ? "!border-red-600" : ""}`}
              placeholder="ex. Buvette"
            />
            <datalist id={`${id}-roles`}>
              {roles.map((r) => <option key={r} value={r} />)}
            </datalist>
            {invalid.roleName && <p id={`${id}-role-error`} className="text-xs text-red-700 mt-1">Indiquez le poste du besoin.</p>}
            <p className="text-xs text-gray-600 mt-1">Un poste existant garde ses réglages, son secteur et son ordre. Un nom nouveau crée un poste.</p>
          </div>
          {choices.length > 1 ? (
            <fieldset aria-describedby={over ? `${id}-over-error` : undefined}>
              <legend className="block text-sm font-medium text-gray-700 mb-1">Jour</legend>
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-x-4">
                {choices.map((c) => (
                  <label key={c.date} className="flex min-h-11 items-center gap-2 text-sm text-gray-900">
                    <input
                      type="radio"
                      name={`${id}-day`}
                      value={c.date}
                      checked={day === c.date}
                      disabled={!!verification}
                      onChange={() => { setDay(c.date); setOver(false) }}
                      className="h-5 w-5 accent-blue-600"
                    />
                    {c.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : choices.length === 1 ? (
            <p className="text-sm text-gray-700">Jour : {choices[0].label}</p>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${id}-start`} className="block text-sm font-medium text-gray-700 mb-1">Début <span aria-hidden="true">*</span></label>
              <input
                ref={startRef}
                id={`${id}-start`}
                type="text"
                inputMode="numeric"
                placeholder="HH:MM"
                value={startTime}
                readOnly={!!verification}
                onChange={(e) => { setStartTime(e.target.value); setOver(false) }}
                onBlur={(e) => setStartTime(normalizeTime(e.target.value))}
                required
                aria-invalid={invalid.startTime || over || undefined}
                aria-describedby={[invalid.startTime && `${id}-start-error`, over && `${id}-over-error`].filter(Boolean).join(" ") || undefined}
                className={`${fieldClass} ${invalid.startTime || over ? "!border-red-600" : ""}`}
              />
              {invalid.startTime && <p id={`${id}-start-error`} className="text-xs text-red-700 mt-1">Indiquez l&apos;heure de début (HH:MM).</p>}
            </div>
            <div>
              <label htmlFor={`${id}-end`} className="block text-sm font-medium text-gray-700 mb-1">Fin <span aria-hidden="true">*</span></label>
              <input
                ref={endRef}
                id={`${id}-end`}
                type="text"
                inputMode="numeric"
                placeholder="HH:MM"
                value={endTime}
                readOnly={!!verification}
                onChange={(e) => { setEndTime(e.target.value); setOver(false) }}
                onBlur={(e) => setEndTime(normalizeTime(e.target.value))}
                required
                aria-invalid={invalid.endTime || invalid.sameTime || over || undefined}
                aria-describedby={[(invalid.endTime || invalid.sameTime) && `${id}-end-error`, over && `${id}-over-error`].filter(Boolean).join(" ") || undefined}
                className={`${fieldClass} ${invalid.endTime || invalid.sameTime || over ? "!border-red-600" : ""}`}
              />
              {(invalid.endTime || invalid.sameTime) && (
                <p id={`${id}-end-error`} className="text-xs text-red-700 mt-1">
                  {invalid.sameTime ? "La fin doit être différente du début." : "Indiquez l'heure de fin (HH:MM)."}
                </p>
              )}
            </div>
          </div>
          {over && <p id={`${id}-over-error`} className="text-sm text-red-700 -mt-2">{NEED_OVER_ERROR}</p>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${id}-capacity`} className="block text-sm font-medium text-gray-700 mb-1">Places <span aria-hidden="true">*</span></label>
              <input
                ref={capacityRef}
                id={`${id}-capacity`}
                type="number"
                min="1"
                inputMode="numeric"
                value={capacity}
                readOnly={!!verification}
                onChange={(e) => setCapacity(e.target.value)}
                required
                aria-invalid={invalid.capacity || undefined}
                aria-describedby={invalid.capacity ? `${id}-capacity-error` : undefined}
                className={`${fieldClass} ${invalid.capacity ? "!border-red-600" : ""}`}
              />
              {invalid.capacity && <p id={`${id}-capacity-error`} className="text-xs text-red-700 mt-1">Indiquez au moins une place.</p>}
            </div>
            <div>
              <label htmlFor={`${id}-place`} className="block text-sm font-medium text-gray-700 mb-1">Lieu de rendez-vous (facultatif)</label>
              <input
                id={`${id}-place`}
                type="text"
                value={locationDetails}
                readOnly={!!verification}
                onChange={(e) => setLocationDetails(e.target.value)}
                className={fieldClass}
                placeholder="ex. Buvette, entrée sud"
              />
            </div>
          </div>
          {(error || verification === "shifts") && (
            <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
              {verification === "shifts" ? (
                <>
                  Le créneau a peut-être été créé. Pour le vérifier, ouvrez la page «&nbsp;
                  <Link href={`/admin/events/${eventId}/shifts`} ref={shiftsLinkRef} className={linkClass}>Créneaux</Link>&nbsp;».
                </>
              ) : error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {verification !== "shifts" && (
              <button
                type="button"
                onClick={createNeed}
                aria-disabled={saving || undefined}
                className={`min-h-11 px-4 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${saving ? "opacity-50 cursor-not-allowed" : ""}`}
              >
                {submitLabel}
              </button>
            )}
            <button type="button" onClick={() => { if (!saving) close() }} aria-disabled={saving || undefined} className="min-h-11 px-4 rounded-xl border border-gray-500 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 aria-disabled:opacity-50">
              Annuler
            </button>
            <p className="text-sm text-gray-700">Le début est proposé à l&apos;heure actuelle, arrondie au quart d&apos;heure précédent.</p>
          </div>
        </div>
      )}

      {open && step === "notify" && created && (
        <div role="group" aria-labelledby={`${id}-notify`} className="space-y-4 border-t border-gray-200 pt-4">
          <div>
            <h3 id={`${id}-notify`} ref={stepHeadingRef} tabIndex={-1} className="text-sm font-semibold text-gray-900 focus:outline-none">Étape 2 sur 2 : prévenir</h3>
            <p className="text-sm text-gray-800 mt-1">
              <strong className="font-semibold">{shiftLine}</strong> ajouté, {created.capacity} place{created.capacity > 1 ? "s" : ""}.
            </p>
            {createdNotice && <p className="text-sm text-gray-800 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 mt-1">{createdNotice}</p>}
            {sent && (
              <p className="text-sm text-gray-800 mt-1">
                {people(sent.sent)} prévenue{sent.sent > 1 ? "s" : ""} par email.
                {sent.pushRequested && ((sent.pushDevices ?? 0) > 0 ? ` Notification aussi sur ${sent.pushDevices} appareil${(sent.pushDevices ?? 0) > 1 ? "s" : ""}.` : " Aucun appareil abonné : pas de notification.")}
              </p>
            )}
          </div>

          {created.assignedOnly ? (
            <div role="note" className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-2">
              <p className="text-sm text-gray-800">
                Ce poste est attribué par l&apos;organisation uniquement : il n&apos;est jamais proposé aux bénévoles par email.
              </p>
              <p className="text-sm">
                <Link href={`/admin/events/${eventId}/registrations?shift=${encodeURIComponent(created.id)}`} className={linkClass}>
                  Ajouter une personne à la main depuis les inscriptions
                </Link>
              </p>
            </div>
          ) : blocked ? (
            <div role="note" className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2 forced-colors:border-[CanvasText]">
              <p className="text-sm text-amber-950">{blocked}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                <Link href={`/admin/events/${eventId}/edit`} className={linkClass}>Ouvrir les inscriptions</Link>
                <Link href={`/admin/events/${eventId}/registrations?shift=${encodeURIComponent(created.id)}`} className={linkClass}>
                  Ajouter une personne à la main depuis les inscriptions
                </Link>
              </div>
            </div>
          ) : loadingContext ? (
            <p aria-busy="true" className="text-sm text-gray-700">Préparation de la liste des bénévoles…</p>
          ) : contextError ? (
            <div className="space-y-2">
              <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{contextError}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                <button type="button" onClick={() => { if (created) void loadContext(created.id) }} className={linkClass}>Réessayer</button>
                <Link href={`/admin/events/${eventId}/registrations?shift=${encodeURIComponent(created.id)}`} className={linkClass}>
                  Ajouter une personne à la main depuis les inscriptions
                </Link>
              </div>
            </div>
          ) : context ? (
            <OpenShiftsFinder
              eventId={eventId}
              shifts={context.shifts}
              eventShifts={context.eventShifts}
              members={context.members}
              registrations={context.registrations}
              invites={context.invites}
              declines={context.declines}
              absences={context.absences}
              tags={context.tags}
              initialShiftIds={[context.shift.id]}
              today={choices[0]?.date ?? day}
              timeZone={timeZone}
              registeredTodayDefault
              pushDefaultOn
              lockedShift
              eventOverlapsAllowed={eventOverlapsAllowed}
              onSent={(result) => {
                setSent(result)
                announce(`Étape 2 terminée : email envoyé à ${people(result.sent)}.${result.pushRequested && (result.pushDevices ?? 0) > 0 ? ` Notification sur ${result.pushDevices} appareil${(result.pushDevices ?? 0) > 1 ? "s" : ""}.` : ""}`)
              }}
            />
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => close()} className="min-h-11 px-4 rounded-xl border border-gray-500 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              Terminer
            </button>
            <p className="text-sm text-gray-700">Le créneau reste sur le tableau, même sans envoi.</p>
          </div>
        </div>
      )}
    </section>
  )
}
