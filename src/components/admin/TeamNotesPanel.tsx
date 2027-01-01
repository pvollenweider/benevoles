"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import OrganisationNoteForm from "@/components/admin/OrganisationNoteForm"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { groupTeamNotes, noteMessageHref, teamNoteWhen, type AdminTeamNote } from "@/lib/team-notes"
import { RETENTION_DAYS } from "@/lib/retention"

/** The notes between teams (#1928) on « Jour J », by poste: the organisers read them, can delete one, show their own to a poste and reuse it in an email. */

const REGION_ID = "admin-team-notes"
const TITLE_ID = "admin-team-notes-title"
/** Voiced only: the confirmation already shows it. */
const byId = (id: string) => () => document.getElementById(id)
const deleteId = (noteId: string) => `admin-team-note-delete-${noteId}`
const BUTTON = "min-h-11 rounded-xl px-4 py-2 text-sm font-medium aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"

export default function TeamNotesPanel({ eventId, orgName, initialNotes, timeZone, postes = null }: {
  eventId: string
  /** Signs the organisers' notes. */
  orgName: string
  initialNotes: AdminTeamNote[]
  timeZone: string
  /** The postes one can write to; null while the setting is off: the notes left can only be deleted. */
  postes?: string[] | null
}) {
  const t = useTranslations("dayOf")
  const tTasks = useTranslations("dayOf.tasks")
  const [notes, setNotes] = useState(initialNotes)
  const [confirming, setConfirming] = useState<string | null>(null)
  // Another « Secteur », or a fresh page: its notes. The text being written stays in the form.
  const [loaded, setLoaded] = useState(initialNotes)
  if (loaded !== initialNotes) {
    setLoaded(initialNotes)
    setNotes(initialNotes)
    setConfirming(null)
  }
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")

  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; after?: () => void } | null>(null)
  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    if (isFocusDropped(active) || !!document.getElementById(REGION_ID)?.contains(active)) focusFirstAvailable(focusRequest.candidates)
    focusRequest.after?.()
  }, [focusRequest])

  const groups = groupTeamNotes(notes)

  // Read when the answer lands: the « Secteur » may have changed since the note was sent.
  const postesNow = useRef(postes)
  useEffect(() => { postesNow.current = postes }, [postes])
  function shown(note: AdminTeamNote) {
    if (postesNow.current?.includes(note.roleName)) setNotes((list) => [note, ...list.filter((n) => n.id !== note.id)])
  }

  function keep(noteId: string) {
    if (busy) return
    setConfirming(null)
    setFocusRequest({ candidates: [byId(deleteId(noteId))] })
  }

  async function remove(noteId: string) {
    if (busy) return
    setBusy(true)
    announce(setStatus, t("notes.deleting"))
    setError("")
    let gone = false
    try {
      const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/team-notes/${encodeURIComponent(noteId)}`, { method: "DELETE" })
      // Already deleted (its author, another organiser): the same result.
      gone = res.ok || res.status === 404
    } catch {
      gone = false
    }
    setBusy(false)
    setConfirming(null)
    if (!gone) {
      setStatus("")
      setFocusRequest({ candidates: [byId(deleteId(noteId)), byId(TITLE_ID)], after: () => announce(setError, t("notes.failed")) })
      return
    }
    const order = groups.flatMap((g) => g.notes.map((n) => n.id))
    const i = order.indexOf(noteId)
    setNotes((list) => list.filter((n) => n.id !== noteId))
    const neighbours = [order[i + 1], order[i - 1]].filter((id): id is string => !!id)
    setFocusRequest({ candidates: [...neighbours.map((id) => byId(deleteId(id))), byId(TITLE_ID)], after: () => announce(setStatus, t("notes.deleted")) })
  }

  return (
    <section id={REGION_ID} aria-labelledby={TITLE_ID} className="space-y-3 border-t border-gray-200 pt-4">
      <h2 id={TITLE_ID} tabIndex={-1} className="text-base font-semibold text-gray-900 focus:outline-none">{t("notes.title")}</h2>
      <p className="text-sm text-gray-700">{t("notes.intro", { days: RETENTION_DAYS.teamNote })}</p>
      <p role="status" className={status && status !== t("notes.deleting") ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      <p role="alert" className={error ? "text-sm text-red-800" : "sr-only"}>{error}</p>
      {postes && <OrganisationNoteForm eventId={eventId} orgName={orgName} postes={postes} onShown={shown} />}
      {groups.length === 0 && <p className="text-sm text-gray-700">{t("notes.none")}</p>}
      {groups.map((g) => (
        <div key={g.roleName} className="space-y-2">
          <h3 className="break-words text-sm font-semibold text-gray-900">{g.roleName}</h3>
          <ul role="list" className="space-y-2">
            {g.notes.map((note) => {
              const when = teamNoteWhen(tTasks, note.createdAt, timeZone)
              const open = confirming === note.id
              return (
                <li key={note.id} className="rounded-xl border border-gray-200 bg-white p-3">
                  <p className="break-words text-xs text-gray-700"><span className="font-semibold text-gray-900">{note.author}</span>, <time dateTime={note.createdAt}>{when}</time></p>
                  <p className="mt-1 whitespace-pre-line break-words text-sm text-gray-900">{note.text}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-6">
                    <button
                      id={deleteId(note.id)}
                      type="button"
                      aria-expanded={open}
                      aria-controls={open ? `admin-team-note-confirm-${note.id}` : undefined}
                      aria-disabled={busy || undefined}
                      onClick={() => { if (busy) return; setConfirming(note.id); setFocusRequest({ candidates: [byId(`admin-team-note-keep-${note.id}`)] }) }}
                      className="-ml-2 min-h-11 rounded-xl px-2 text-sm font-medium text-red-700 underline underline-offset-2 hover:text-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                    >
                      {t.rich(note.byOrganisation ? "notes.deleteOwn" : "notes.delete", {
                        author: note.author ?? "", when, poste: g.roleName, span: (chunks) => <span className="sr-only">{chunks}</span>,
                      })}
                    </button>
                    {postes && note.byOrganisation && (
                      // A full load, not a client navigation: the form takes the focus on its notice.
                      <a href={noteMessageHref(eventId, note.id)} className="-ml-2 inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                        <span>{t.rich("notes.email", { when, poste: g.roleName, span: (chunks) => <span className="sr-only">{chunks}</span> })}</span>
                      </a>
                    )}
                  </div>
                  {open && (
                    <div
                      id={`admin-team-note-confirm-${note.id}`}
                      role="alertdialog"
                      aria-labelledby={`admin-team-note-confirm-title-${note.id}`}
                      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); keep(note.id) } }}
                      className="mt-2 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3"
                    >
                      <p id={`admin-team-note-confirm-title-${note.id}`} className="text-sm font-medium text-red-800">{t("notes.sure")}</p>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button type="button" onClick={() => remove(note.id)} aria-disabled={busy || undefined} className={`${BUTTON} bg-red-700 text-white hover:bg-red-800 focus-visible:outline-red-700`}>{t("notes.yes")}</button>
                        <button id={`admin-team-note-keep-${note.id}`} type="button" onClick={() => keep(note.id)} aria-disabled={busy || undefined} className={`${BUTTON} border border-gray-300 bg-white text-gray-800 hover:bg-gray-50 focus-visible:outline-blue-600`}>{t("notes.no")}</button>
                      </div>
                      {busy && <p className="text-xs text-red-800">{t("notes.deleting")}</p>}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
