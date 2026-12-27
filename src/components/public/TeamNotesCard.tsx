"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useRegistrantWord } from "@/components/public/RegistrantWordContext"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { requireTokenPath } from "@/lib/token-path"
import { TEAM_NOTE_ERRORS, TEAM_NOTE_MAX, teamNoteProblem, teamNoteWhen, type TeamNotesData, type TeamNoteView } from "@/lib/team-notes"
import {
  TEAM_NOTE_DELETE_FAILED, TEAM_NOTE_DELETED, TEAM_NOTE_FAILED, TEAM_NOTE_LABEL, TEAM_NOTE_LATER, TEAM_NOTE_POSTED, TEAM_NOTE_SUBMIT,
  TEAM_NOTE_UNNAMED, TEAM_NOTE_WARNING, TEAM_NOTES_EMPTY, TEAM_NOTES_INTRO, TEAM_NOTES_TITLE, teamNoteHint,
} from "@/lib/team-notes-copy"

/**
 * « Les mots de l'équipe » (#1928) on the personal page: for each poste of the person, the latest
 * notes, and once their shift has started a field to leave one. Loads its own data and shows
 * nothing while the event has the notes off. The live regions stay mounted; a text that could not
 * be sent stays in its field, with the reason linked to it.
 */

const REGION_ID = "team-notes"
const TITLE_ID = "team-notes-title"
const PRIMARY = "min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const SECONDARY = "min-h-11 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const DANGER = "min-h-11 rounded-xl bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"

/** Voiced only: the button and the confirmation already show it. */
const SENDING = "Envoi en cours…"
const DELETING = "Suppression en cours…"

const byId = (id: string) => () => document.getElementById(id)
const deleteId = (noteId: string) => `team-note-delete-${noteId}`
const isData = (v: unknown): v is TeamNotesData => {
  const x = v as { available?: unknown; roles?: unknown } | null
  return x?.available === false || (x?.available === true && Array.isArray(x.roles))
}

export default function TeamNotesCard({ token, timeZone, refreshKey = 0 }: {
  token: string
  timeZone: string
  /** Bumped by the page after a change of its registrations: the card reads again. */
  refreshKey?: number
}) {
  const word = useRegistrantWord()
  const [data, setData] = useState<TeamNotesData | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  // Only the latest answer lands: an older read never brings back a note deleted since.
  const seq = useRef(0)

  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; after?: () => void } | null>(null)
  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    if (isFocusDropped(active) || !!document.getElementById(REGION_ID)?.contains(active)) focusFirstAvailable(focusRequest.candidates)
    focusRequest.after?.()
  }, [focusRequest])

  useEffect(() => {
    const n = ++seq.current
    fetch(requireTokenPath("/api/public/registrations", token, "/team-notes"))
      .then((r) => (r.ok ? r.json() : null))
      .then((next) => { if (n === seq.current && isData(next)) setData(next) })
      // Optional card: a failure leaves it out, never the page.
      .catch(() => {})
  }, [token, refreshKey])

  async function send(method: "POST" | "DELETE", body: object): Promise<{ data: TeamNotesData } | { error: string | null }> {
    const n = ++seq.current
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, "/team-notes"), {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      })
      const answer = await res.json().catch(() => null)
      if (res.ok && isData(answer)) {
        if (n === seq.current) setData(answer)
        return { data: answer }
      }
      return { error: res.status < 500 && typeof answer?.error === "string" ? answer.error : null }
    } catch {
      return { error: null }
    }
  }

  async function post(shiftId: string) {
    if (busy) return
    const fieldId = `team-note-${shiftId}`
    const fail = (text: string) => {
      setFieldErrors((e) => ({ ...e, [shiftId]: "" }))
      setFocusRequest({ candidates: [byId(fieldId)], after: () => announce((t) => setFieldErrors((e) => ({ ...e, [shiftId]: t })), text) })
    }
    setStatus("")
    setError("")
    const text = drafts[shiftId] ?? ""
    const problem = teamNoteProblem(text)
    if (problem) return fail(TEAM_NOTE_ERRORS[problem])
    setBusy(shiftId)
    announce(setStatus, SENDING)
    const result = await send("POST", { shiftId, text })
    setBusy(null)
    if ("error" in result) {
      setStatus("")
      return fail(result.error ?? TEAM_NOTE_FAILED)
    }
    setFieldErrors((e) => ({ ...e, [shiftId]: "" }))
    setDrafts((d) => ({ ...d, [shiftId]: "" }))
    setFocusRequest({ candidates: [byId(fieldId), byId(TITLE_ID)], after: () => announce(setStatus, TEAM_NOTE_POSTED) })
  }

  async function remove(note: TeamNoteView, mine: string[]) {
    if (busy) return
    setStatus("")
    setError("")
    setBusy(note.id)
    announce(setStatus, DELETING)
    const i = mine.indexOf(note.id)
    const result = await send("DELETE", { noteId: note.id })
    setBusy(null)
    setConfirming(null)
    if ("error" in result) {
      setStatus("")
      setFocusRequest({ candidates: [byId(deleteId(note.id)), byId(TITLE_ID)], after: () => announce(setError, result.error ?? TEAM_NOTE_DELETE_FAILED) })
      return
    }
    const neighbours = [mine[i + 1], mine[i - 1]].filter((id): id is string => !!id)
    setFocusRequest({ candidates: [...neighbours.map((id) => byId(deleteId(id))), byId(TITLE_ID)], after: () => announce(setStatus, TEAM_NOTE_DELETED) })
  }

  function keep(noteId: string) {
    if (busy) return
    setConfirming(null)
    setFocusRequest({ candidates: [byId(deleteId(noteId))] })
  }

  return (
    // Without a box while there is nothing to show: an empty one would widen the page's spacing.
    <div id={REGION_ID} className={data?.available || status || error ? "scroll-mt-4" : "contents"}>
      <p role="status" className={status && status !== SENDING && status !== DELETING ? "mb-2 text-sm text-green-800" : "sr-only"}>{status}</p>
      <p role="alert" className={error ? "mb-2 text-sm text-red-800" : "sr-only"}>{error}</p>
      {data?.available && (
        <section aria-labelledby={TITLE_ID} className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
          <div>
            <h2 id={TITLE_ID} tabIndex={-1} className="text-sm font-semibold text-gray-900 focus:outline-none">{TEAM_NOTES_TITLE}</h2>
            <p className="mt-1 text-sm text-gray-700">{TEAM_NOTES_INTRO}</p>
          </div>
          {data.roles.map((role) => {
            const shiftId = role.writeShiftId
            const draft = shiftId ? drafts[shiftId] ?? "" : ""
            const fieldError = shiftId ? fieldErrors[shiftId] : ""
            const mine = role.notes.filter((n) => n.mine).map((n) => n.id)
            return (
              <div key={role.roleName} className="space-y-3 border-t border-gray-100 pt-3">
                <h3 className="break-words text-sm font-semibold text-gray-900">{role.roleName}</h3>
                {role.notes.length === 0 && <p className="text-sm text-gray-700">{TEAM_NOTES_EMPTY}</p>}
                {role.notes.length > 0 && (
                  <ul role="list" className="space-y-3">
                    {role.notes.map((note) => {
                      const when = teamNoteWhen(note.createdAt, timeZone)
                      const open = confirming === note.id
                      return (
                        <li key={note.id} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                          <p className="break-words text-xs text-gray-700">
                            <span className="font-semibold text-gray-900">{note.mine ? "Toi" : note.author ?? TEAM_NOTE_UNNAMED}</span>, <time dateTime={note.createdAt}>{when}</time>
                          </p>
                          <p className="mt-1 whitespace-pre-line break-words text-sm text-gray-900">{note.text}</p>
                          {note.mine && (
                            <button
                              id={deleteId(note.id)}
                              type="button"
                              aria-expanded={open}
                              aria-controls={open ? `team-note-confirm-${note.id}` : undefined}
                              aria-disabled={busy !== null || undefined}
                              onClick={() => { if (busy) return; setConfirming(note.id); setFocusRequest({ candidates: [byId(`team-note-keep-${note.id}`)] }) }}
                              className="-ml-2 mt-1 min-h-11 rounded-xl px-2 text-sm font-medium text-red-700 underline underline-offset-2 hover:text-red-800 aria-disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                            >
                              Supprimer{" "}<span className="sr-only">ton mot, {when}, poste {role.roleName}</span>
                            </button>
                          )}
                          {open && (
                            <div
                              id={`team-note-confirm-${note.id}`}
                              role="alertdialog"
                              aria-labelledby={`team-note-confirm-title-${note.id}`}
                              onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); keep(note.id) } }}
                              className="mt-2 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3"
                            >
                              <p id={`team-note-confirm-title-${note.id}`} className="text-sm font-medium text-red-800">Supprimer ce mot pour tout le monde ?</p>
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <button type="button" onClick={() => remove(note, mine)} aria-disabled={busy !== null || undefined} className={DANGER}>Oui, supprimer</button>
                                <button id={`team-note-keep-${note.id}`} type="button" onClick={() => keep(note.id)} aria-disabled={busy !== null || undefined} className={SECONDARY}>Non, garder ce mot</button>
                              </div>
                              {busy === note.id && <p className="text-xs text-red-800">{DELETING}</p>}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
                {shiftId ? (
                  <form noValidate onSubmit={(e) => { e.preventDefault(); void post(shiftId) }} className="space-y-2">
                    <label htmlFor={`team-note-${shiftId}`} className="block text-sm font-medium text-gray-900">
                      {TEAM_NOTE_LABEL}{data.roles.length > 1 && <>{" "}<span className="sr-only">du poste {role.roleName}</span></>}
                    </label>
                    <p id={`team-note-warning-${shiftId}`} className="text-sm text-gray-700">{TEAM_NOTE_WARNING}</p>
                    <textarea
                      id={`team-note-${shiftId}`}
                      rows={3}
                      maxLength={TEAM_NOTE_MAX}
                      value={draft}
                      readOnly={busy === shiftId}
                      onChange={(e) => setDrafts((d) => ({ ...d, [shiftId]: e.target.value }))}
                      aria-invalid={fieldError ? true : undefined}
                      aria-describedby={`${fieldError ? `team-note-error-${shiftId} ` : ""}team-note-warning-${shiftId} team-note-hint-${shiftId}`}
                      className="block w-full min-w-0 rounded-lg border border-gray-500 px-3 py-2 text-base text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    />
                    <p id={`team-note-error-${shiftId}`} role="alert" className={fieldError ? "text-sm text-red-800" : "sr-only"}>{fieldError ?? ""}</p>
                    <p id={`team-note-hint-${shiftId}`} className="text-xs text-gray-700">{teamNoteHint(data.signedAs, word)} {draft.length}/{TEAM_NOTE_MAX} caractères.</p>
                    <button type="submit" aria-disabled={busy !== null || undefined} className={PRIMARY}>{busy === shiftId ? SENDING : TEAM_NOTE_SUBMIT}{data.roles.length > 1 && <span className="sr-only">, poste {role.roleName}</span>}</button>
                  </form>
                ) : (
                  <p className="text-sm text-gray-700">{TEAM_NOTE_LATER}</p>
                )}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}
