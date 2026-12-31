"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import ModalShell from "./ModalShell"
import {
  candidateReasons, checkAllSelectable, exclusionSentence, findCandidates, placesLeftLabel, registeredOnLocalDay, reservedForText, shiftDay, shiftHours, shiftName,
  OPEN_SHIFTS_MAX_RECIPIENTS, OPEN_SHIFTS_NOTE_MAX,
  type AbsenceRef, type EventShiftRef, type InviteRef, type LiveRegistration, type OpenShift, type PoolMember,
} from "@/lib/open-shifts"
import type { ShiftDeclineRef } from "@/lib/shift-declines"

const NO_ABSENCES: AbsenceRef[] = []
import { fold } from "@/lib/text-fold"
import { spokenStaffingState, staffingStateText } from "@/lib/staffing-text"

type Props = {
  eventId: string
  /** Underfilled shifts, in time order. */
  shifts: OpenShift[]
  eventShifts: EventShiftRef[]
  members: PoolMember[]
  registrations: LiveRegistration[]
  invites: InviteRef[]
  declines: ShiftDeclineRef[]
  /** Members' absences not over yet (#1923); optional for the per-shift panel's older payloads. */
  absences?: AbsenceRef[]
  tags: string[]
  initialShiftIds: string[]
  /** "YYYY-MM-DD" in the organisation's zone, for « Inscrits aujourd'hui » (#1304). */
  today?: string
  timeZone?: string
  /** On in the « Ajouter un besoin » flow, off on the usual page (#1304). */
  registeredTodayDefault?: boolean
  /** On in the « Ajouter un besoin » flow, off on the usual page (#1304). */
  pushDefaultOn?: boolean
  /** One shift fixed by the flow: the picker is replaced by its name. */
  lockedShift?: boolean
  /** The event allows overlapping shifts (#1467): an overlap is offered, not marked. */
  eventOverlapsAllowed?: boolean
  /** Below a heading of its own (« Choisir vous-même à qui écrire », #1927): its sections are one level down. */
  nested?: boolean
  onSent?: (sent: Sent) => void
}

type DryRun = { recipients: number; skipped: number; noLongerOpen: number; newInvitations: number; audience: string; previewName: string; preview: { subject: string; html: string }; pushDevices?: number }
type Sent = { sent: number; skipped: number; noLongerOpen: number; newInvitations: number; audience: string; pushRequested?: boolean; pushDevices?: number }

const linkClass =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * The shifts to propose, the members with the reasons they're listed, a manual selection, a
 * preview, then one email per person (#566). Nothing is ever ticked by the page itself.
 */
export default function OpenShiftsFinder({ eventId, shifts, eventShifts, members, registrations, invites, declines, absences = NO_ABSENCES, tags, initialShiftIds, today, timeZone, registeredTodayDefault = false, pushDefaultOn = false, lockedShift = false, eventOverlapsAllowed = false, nested = false, onSent }: Props) {
  const t = useTranslations("findVolunteers")
  const tState = useTranslations("staffingState")
  const router = useRouter()
  const Heading = nested ? "h3" : "h2"
  const id = useId()
  const [shiftIds, setShiftIds] = useState<Set<string>>(() => new Set(initialShiftIds))
  const [tag, setTag] = useState("")
  const [search, setSearch] = useState("")
  const [includeDeclined, setIncludeDeclined] = useState(false)
  const [registeredToday, setRegisteredToday] = useState(registeredTodayDefault)
  const [push, setPush] = useState(pushDefaultOn)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [note, setNote] = useState("")
  const [dry, setDry] = useState<DryRun | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<Sent | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const resultRef = useRef<HTMLHeadingElement>(null)
  const shiftsHeadingRef = useRef<HTMLHeadingElement>(null)
  const [restarts, setRestarts] = useState(0)

  const chosenShifts = useMemo(() => (lockedShift ? shifts : shifts.filter((s) => shiftIds.has(s.id))), [shifts, shiftIds, lockedShift])
  const anyDeclined = invites.some((i) => i.declined)
  // « Inscrits aujourd'hui » (#1304): active registrations on a shift overlapping the local day.
  const todayIds = useMemo(
    () => (today && timeZone ? registeredOnLocalDay(registrations, eventShifts, today, timeZone) : null),
    [registrations, eventShifts, today, timeZone],
  )
  const viewMembers = useMemo(
    () => (registeredToday && todayIds ? members.filter((m) => todayIds.has(m.id)) : members),
    [members, registeredToday, todayIds],
  )
  // Every member that could be written to for these shifts, whatever the tag shown: a person ticked
  // under one tag stays ticked when the filter changes.
  const all = useMemo(
    () => findCandidates({ shifts: chosenShifts, eventShifts, members, registrations, invites, declines, absences, includeDeclined, eventOverlapsAllowed }),
    [chosenShifts, eventShifts, members, registrations, invites, declines, absences, includeDeclined, eventOverlapsAllowed],
  )
  const view = useMemo(
    () => (tag || registeredToday ? findCandidates({ shifts: chosenShifts, eventShifts, members: viewMembers, registrations, invites, declines, absences, includeDeclined, tag, eventOverlapsAllowed }) : all),
    [all, tag, registeredToday, viewMembers, chosenShifts, eventShifts, registrations, invites, declines, absences, includeDeclined, eventOverlapsAllowed],
  )
  const q = fold(search.trim())
  const listed = q ? view.candidates.filter((c) => fold(`${c.member.firstName} ${c.member.lastName}`).includes(q)) : view.candidates
  const chosen = all.candidates.filter((c) => c.selectable && selected.has(c.member.id))
  const excludedText = exclusionSentence(t, view.excluded)
  const tooMany = chosen.length > OPEN_SHIFTS_MAX_RECIPIENTS
  const canPreview = chosenShifts.length > 0 && chosen.length > 0 && !tooMany
  const selectableListed = listed.filter((c) => c.selectable)
  const canCheckAll = selectableListed.length > 0 && chosen.length < OPEN_SHIFTS_MAX_RECIPIENTS
  const countText = chosenShifts.length === 0
    ? ""
    : listed.length === 0 ? t("members.none") : t("members.listed", { count: listed.length })
  // The live count is voiced once the filters settle (500 ms after the last change), not at
  // every keystroke; ticking a box changes nothing in it.
  const [announcedCount, setAnnouncedCount] = useState("")
  useEffect(() => {
    const t = setTimeout(() => setAnnouncedCount(countText), 500)
    return () => clearTimeout(t)
  }, [countText])

  // Layout effects: they run before ModalShell gives the focus back to a trigger that is gone.
  useLayoutEffect(() => { if (sent) resultRef.current?.focus() }, [sent])
  // « Chercher pour d'autres créneaux » unmounts itself: land on the shifts.
  useLayoutEffect(() => { if (restarts > 0) shiftsHeadingRef.current?.focus() }, [restarts])

  function toggle(set: Set<string>, value: string): Set<string> {
    const next = new Set(set)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    return next
  }

  const body = (dryRun: boolean) => JSON.stringify({
    shiftIds: chosenShifts.map((s) => s.id),
    volunteerIds: chosen.map((c) => c.member.id),
    note: note.trim() || undefined,
    includeDeclined,
    registeredToday,
    push,
    dryRun,
  })

  async function preview() {
    if (!canPreview || loadingPreview) return
    setLoadingPreview(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/events/${eventId}/open-shifts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body(true) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) { setError(typeof d?.error === "string" ? d.error : t("preview.failed")); return }
      setDry(d)
    } catch {
      setError(t("preview.offline"))
    } finally {
      setLoadingPreview(false)
    }
  }

  async function send() {
    if (sending) return
    setSending(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/events/${eventId}/open-shifts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body(false) })
      const d = await res.json().catch(() => ({}))
      setDry(null)
      if (!res.ok) { setError(t("send.failedKept", { error: typeof d?.error === "string" ? d.error : t("send.failed") })); return }
      setSent(d)
      setSelected(new Set())
      setNote("")
      onSent?.(d)
      router.refresh()
    } catch {
      setDry(null)
      setError(t("send.offline"))
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <section aria-labelledby={`${id}-done`} className="bg-white rounded-2xl border border-green-200 p-5 space-y-3">
        <Heading id={`${id}-done`} ref={resultRef} tabIndex={-1} className="font-semibold text-gray-900 focus:outline-none">
          {t("sent.title", { count: sent.sent })}
        </Heading>
        <p className="text-sm text-gray-700">
          {t("sent.audience", { audience: sent.audience })}
          {sent.newInvitations > 0 && t("sent.invited", { count: sent.newInvitations })}
          {sent.skipped > 0 && t("sent.skipped", { count: sent.skipped })}
          {sent.noLongerOpen > 0 && t("sent.full", { count: sent.noLongerOpen })}
          {sent.pushRequested && ((sent.pushDevices ?? 0) > 0
            ? t("sent.push", { count: sent.pushDevices ?? 0 })
            : t("sent.noPush"))}
        </p>
        <p className="text-sm flex flex-wrap gap-x-4 gap-y-2">
          <Link href={`/admin/events/${eventId}/message`} className={linkClass}>{t("sent.messages")}</Link>
          <Link href={`/admin/events/${eventId}/staffing`} className={linkClass}>{t("sent.back")}</Link>
          <button type="button" onClick={() => { setSent(null); setRestarts((n) => n + 1) }} className={linkClass}>{t("sent.again")}</button>
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby={`${id}-shifts`} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
        <Heading id={`${id}-shifts`} ref={shiftsHeadingRef} tabIndex={-1} className="text-base font-semibold text-gray-900 focus:outline-none">{lockedShift ? t("shifts.one") : t("shifts.several")}</Heading>
        <p id={`${id}-shifts-hint`} className="text-sm text-gray-600">{t("shifts.hint")}</p>
        {lockedShift ? (
          <ul role="list" className="space-y-1">
            {shifts.map((s) => (
              <li key={s.id} className="text-sm">
                <p className="font-medium text-gray-900">{shiftName(s)}, {shiftDay(s.date, "short")}, {shiftHours(t, s)}</p>
                <p className="text-gray-700">
                  {placesLeftLabel(t, s.placesLeft)}
                  {s.staffing && staffingStateText(tState, s.staffing, s.staffing.state) && <>, <span aria-hidden="true">{staffingStateText(tState, s.staffing, s.staffing.state)}</span><span className="sr-only">{spokenStaffingState(tState, s.staffing, s.staffing.state)}</span></>}
                  {(s.reservedTags ?? []).length > 0 && `, ${reservedForText(t, s.reservedTags!)}`}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <div role="group" aria-labelledby={`${id}-shifts`} aria-describedby={`${id}-shifts-hint`}>
          <ul role="list" className="space-y-1">
            {shifts.map((s) => (
              <li key={s.id} className="flex items-start gap-3 py-1">
                <input
                  id={`${id}-shift-${s.id}`}
                  type="checkbox"
                  checked={shiftIds.has(s.id)}
                  onChange={() => setShiftIds((prev) => toggle(prev, s.id))}
                  aria-describedby={`${id}-shift-${s.id}-detail`}
                  className="mt-0.5 h-6 w-6 shrink-0 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500"
                />
                <div className="min-w-0 text-sm">
                  <label htmlFor={`${id}-shift-${s.id}`} className="font-medium text-gray-900">{shiftName(s)}, {shiftDay(s.date, "short")}, {shiftHours(t, s)}</label>
                  <p id={`${id}-shift-${s.id}-detail`} className="text-gray-700">
                    {placesLeftLabel(t, s.placesLeft)}
                    {s.staffing && staffingStateText(tState, s.staffing, s.staffing.state) && <>, <span aria-hidden="true">{staffingStateText(tState, s.staffing, s.staffing.state)}</span><span className="sr-only">{spokenStaffingState(tState, s.staffing, s.staffing.state)}</span></>}
                    {(s.reservedTags ?? []).length > 0 && `, ${reservedForText(t, s.reservedTags!)}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          </div>
        )}
      </section>

      <section aria-labelledby={`${id}-members`} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <Heading id={`${id}-members`} className="text-base font-semibold text-gray-900">{t("members.title")}</Heading>
        {/* Always mounted, so the first announcement isn't lost. */}
        <p role="status" aria-atomic="true" className="sr-only">{announcedCount}</p>
        {chosenShifts.length === 0 ? (
          <p className="text-sm text-gray-700">{t("members.chooseShift")}</p>
        ) : (
          <>
            {todayIds && (
              <label className="flex min-h-11 items-center gap-2 text-sm text-gray-800">
                <input
                  id={`${id}-today`}
                  type="checkbox"
                  checked={registeredToday}
                  onChange={(e) => setRegisteredToday(e.target.checked)}
                  className="h-6 w-6 shrink-0 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500"
                />
                {t("members.registeredToday")}
              </label>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor={`${id}-tag`} className="block text-sm font-medium text-gray-700 mb-1">{t("members.tag")}</label>
                <select id={`${id}-tag`} value={tag} onChange={(e) => setTag(e.target.value)} className="input min-w-40">
                  <option value="">{t("members.all")}</option>
                  {tags.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="flex-1 min-w-48">
                <label htmlFor={`${id}-search`} className="block text-sm font-medium text-gray-700 mb-1">{t("members.search")}</label>
                <input id={`${id}-search`} type="search" value={search} onChange={(e) => setSearch(e.target.value)} className="input w-full" />
              </div>
            </div>
            {anyDeclined && (
              <div className="flex items-start gap-2">
                <input id={`${id}-declined`} type="checkbox" checked={includeDeclined} onChange={(e) => setIncludeDeclined(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500" />
                <label htmlFor={`${id}-declined`} className="text-sm text-gray-800">{t("members.unavailableToo")}</label>
              </div>
            )}

            <div className="text-sm text-gray-700 space-y-1">
              <p>
                {listed.length === 0 ? t("members.none") : t("members.listedByName", { count: listed.length })}
                {" "}{chosen.length === 0 ? t("members.noneTicked") : t("members.ticked", { count: chosen.length })}
              </p>
              {excludedText && <p>{excludedText}</p>}
            </div>
            <p className="text-xs text-gray-600">{t("members.generalHint")}</p>

            {listed.length > 0 && (
              <div role="group" aria-label={t("members.group")}>
              <ul role="list" className="border border-gray-200 rounded-xl divide-y divide-gray-100">
                {listed.map((c) => {
                  const cb = `${id}-m-${c.member.id}`
                  const overlap = c.fits.some((f) => f.status === "overlap")
                  const reasons = candidateReasons(t, c, chosenShifts, timeZone)
                  return (
                    <li key={c.member.id} className={`flex items-start gap-3 px-4 py-3 ${c.selectable ? "" : "bg-gray-50"}`}>
                      <input
                        id={cb}
                        type="checkbox"
                        checked={c.selectable && selected.has(c.member.id)}
                        // aria-disabled, not disabled: the box stays reachable with Tab, its reasons with it.
                        aria-disabled={!c.selectable || undefined}
                        onChange={() => { if (c.selectable) setSelected((prev) => toggle(prev, c.member.id)) }}
                        aria-describedby={`${cb}-reasons`}
                        className="mt-0.5 h-6 w-6 shrink-0 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
                      />
                      <div className="min-w-0 text-sm">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <label htmlFor={cb} className="font-medium text-gray-900">{c.member.firstName} {c.member.lastName}</label>
                          {overlap && (
                            <span className="rounded-full bg-amber-50 border border-amber-300 px-2 py-0.5 text-xs font-medium text-amber-900">{t("members.overlap")}</span>
                          )}
                          {c.absences.length > 0 && (
                            <span className="rounded-full bg-gray-100 border border-gray-400 px-2 py-0.5 text-xs font-medium text-gray-900 forced-colors:border-[CanvasText]">{t("members.absent")}</span>
                          )}
                        </div>
                        <ul role="list" id={`${cb}-reasons`} className="mt-1 space-y-0.5 text-gray-700">
                          {!c.selectable && <li className="font-medium text-gray-900">{t("members.nothing")}</li>}
                          {reasons.map((r) => <li key={r}>{r}</li>)}
                        </ul>
                      </div>
                    </li>
                  )
                })}
              </ul>
              </div>
            )}
            {/* Both always there, so the focus never falls to the page when a list empties. */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <button
                type="button"
                aria-disabled={!canCheckAll || undefined}
                onClick={() => { if (canCheckAll) setSelected((prev) => checkAllSelectable(prev, listed)) }}
                className={`min-h-11 text-sm ${linkClass} ${canCheckAll ? "" : "opacity-60 cursor-not-allowed"}`}
              >
                {t("members.tickAll")}
              </button>
              <button type="button" aria-disabled={chosen.length === 0 || undefined} onClick={() => setSelected(new Set())} className={`min-h-11 text-sm ${linkClass} ${chosen.length === 0 ? "opacity-60 cursor-not-allowed" : ""}`}>{t("members.untickAll")}</button>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby={`${id}-send`} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <Heading id={`${id}-send`} className="text-base font-semibold text-gray-900">{t("email.title")}</Heading>
        <label className="flex min-h-11 items-center gap-2 text-sm text-gray-800">
          <input
            id={`${id}-push`}
            type="checkbox"
            checked={push}
            onChange={(e) => setPush(e.target.checked)}
            aria-describedby={`${id}-push-hint`}
            className="h-6 w-6 shrink-0 rounded border-gray-500 text-blue-600 focus:ring-2 focus:ring-blue-500"
          />
          {t("email.push")}
        </label>
        <p id={`${id}-push-hint`} className="text-xs text-gray-600">{t("email.pushHint")}</p>
        <div>
          <label htmlFor={`${id}-note`} className="block text-sm font-medium text-gray-700 mb-1">{t("email.note")}</label>
          <textarea id={`${id}-note`} rows={3} value={note} maxLength={OPEN_SHIFTS_NOTE_MAX} onChange={(e) => setNote(e.target.value)} aria-describedby={`${id}-note-hint`} className="input w-full" />
          <p id={`${id}-note-hint`} className="text-xs text-gray-600 mt-1">{t("email.noteHint", { count: note.length, max: OPEN_SHIFTS_NOTE_MAX })}</p>
        </div>
        {tooMany && <p id={`${id}-too-many`} className="text-sm text-red-700">{t("email.tooMany", { max: OPEN_SHIFTS_MAX_RECIPIENTS, extra: chosen.length - OPEN_SHIFTS_MAX_RECIPIENTS })}</p>}
        {error && <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={preview}
            aria-disabled={!canPreview || loadingPreview || undefined}
            aria-describedby={tooMany ? `${id}-send-hint ${id}-too-many` : `${id}-send-hint`}
            className={`bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${canPreview && !loadingPreview ? "" : "opacity-50 cursor-not-allowed"}`}
          >
            {loadingPreview ? t("preview.preparing") : t("preview.open")}
          </button>
          <span role="status" className="sr-only">{loadingPreview ? t("preview.preparing") : ""}</span>
          <p id={`${id}-send-hint`} className="text-sm text-gray-700">
            {chosenShifts.length === 0 ? t("preview.needShift") : chosen.length === 0 ? t("preview.needPerson") : t("preview.selection", { people: chosen.length, count: chosenShifts.length })}
          </p>
        </div>
      </section>

      {dry && (
        <ModalShell
          title={t("preview.title")}
          onClose={() => { if (!sending) setDry(null) }}
          panelClassName="max-w-2xl"
          closeOnBackdrop={false}
          initialFocusRef={cancelRef}
          describedBy={`${id}-confirm-text`}
          busy={sending}
        >
          <div className="space-y-3" aria-busy={sending}>
            <p className="text-sm text-gray-700">{t("preview.asReceived", { name: dry.previewName })}</p>
            <p className="text-sm"><span className="font-medium">{t("preview.subject")}</span> {dry.preview.subject}</p>
            <iframe title={t("preview.content")} sandbox="" srcDoc={dry.preview.html} className="w-full h-[50vh] max-h-[28rem] border border-gray-200 rounded-lg bg-white" />
            <p id={`${id}-confirm-text`} className="text-sm text-gray-800">
              {t.rich("preview.recipients", { count: dry.recipients, audience: dry.audience, strong: (chunks) => <strong>{chunks}</strong> })}
              {dry.newInvitations > 0 && t("preview.invited", { count: dry.newInvitations })}
              {dry.skipped > 0 && t("preview.skipped", { count: dry.skipped })}
              {dry.noLongerOpen > 0 && t("preview.full", { count: dry.noLongerOpen })}
              {push && ((dry.pushDevices ?? 0) > 0
                ? t("preview.push", { count: dry.pushDevices ?? 0 })
                : t("preview.noPush"))}
              {" "}{t("preview.final")}
            </p>
            <div className="flex flex-wrap gap-3 justify-end">
              <button ref={cancelRef} type="button" aria-disabled={sending || undefined} onClick={() => { if (!sending) setDry(null) }} className="text-sm text-gray-700 px-3 py-2 rounded hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                {t("preview.back")}
              </button>
              <button type="button" aria-disabled={sending || undefined} onClick={send} className={`bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${sending ? "opacity-50" : ""}`}>
                {sending ? t("send.sending") : t("send.button", { count: dry.recipients })}
              </button>
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  )
}
