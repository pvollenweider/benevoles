"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useRegistrantWord } from "@/components/public/RegistrantWordContext"
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { refusalOf } from "@/i18n/refusal"
import { replyText } from "@/i18n/reply"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { requireTokenPath } from "@/lib/token-path"
import { TEAM_NOTE_MAX, teamNoteProblem, teamNoteWhen, type TeamNotesData, type TeamNoteView } from "@/lib/team-notes"
import { RETENTION_DAYS } from "@/lib/retention"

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

/** The refusals the card has its own text for (messages/fr/personal/team-notes.json, `error`). */
const REFUSALS = ["empty", "too_long", "closed", "gone"] as const

const byId = (id: string) => () => document.getElementById(id)
const srOnly = (chunks: ReactNode) => <span className="sr-only">{chunks}</span>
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
  const t = useTranslations("teamNotes")
  const tReplies = useTranslations("replies")
  const tCommon = useTranslations("common")
  /** On the postes, which the association named. */
  const ownLang = frenchLang(useLocale())
  const [data, setData] = useState<TeamNotesData | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  /** The last sentence of the server the card has no text for: French, and marked so where it is shown. */
  const [serverText, setServerText] = useState<string | null>(null)
  const langOf = (text: string) => (text && text === serverText ? ownLang : undefined)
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

  const errorText = (code: (typeof REFUSALS)[number]) => t(`error.${code}`, { max: String(TEAM_NOTE_MAX) })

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
      if (res.status >= 500) return { error: null }
      const refusal = refusalOf(answer, [...REFUSALS, "none"], "none")
      if ("french" in refusal) {
        const said = replyText(answer, tReplies) ?? { text: refusal.french, french: true }
        if (said.french) setServerText(said.text)
        return { error: said.text }
      }
      return { error: refusal.code === "none" ? null : errorText(refusal.code) }
    } catch {
      return { error: null }
    }
  }

  async function post(shiftId: string) {
    if (busy) return
    const fieldId = `team-note-${shiftId}`
    const fail = (text: string) => {
      setFieldErrors((e) => ({ ...e, [shiftId]: "" }))
      setFocusRequest({ candidates: [byId(fieldId)], after: () => announce((said) => setFieldErrors((e) => ({ ...e, [shiftId]: said })), text) })
    }
    setStatus("")
    setError("")
    const text = drafts[shiftId] ?? ""
    const problem = teamNoteProblem(text)
    if (problem) return fail(errorText(problem))
    setBusy(shiftId)
    // At once, not a frame later: it would stay after a request that failed immediately.
    setStatus(t("sending"))
    const result = await send("POST", { shiftId, text })
    setBusy(null)
    if ("error" in result) {
      setStatus("")
      return fail(result.error ?? t("error.notPosted"))
    }
    setFieldErrors((e) => ({ ...e, [shiftId]: "" }))
    setDrafts((d) => ({ ...d, [shiftId]: "" }))
    setFocusRequest({ candidates: [byId(fieldId), byId(TITLE_ID), byId(REGION_ID)], after: () => setStatus(t("posted")) })
  }

  async function remove(note: TeamNoteView, mine: string[]) {
    if (busy) return
    setStatus("")
    setError("")
    setBusy(note.id)
    setStatus(t("deleting"))
    const i = mine.indexOf(note.id)
    const result = await send("DELETE", { noteId: note.id })
    setBusy(null)
    setConfirming(null)
    if ("error" in result) {
      setStatus("")
      setFocusRequest({ candidates: [byId(deleteId(note.id)), byId(TITLE_ID)], after: () => announce(setError, result.error ?? t("error.notDeleted")) })
      return
    }
    const neighbours = [mine[i + 1], mine[i - 1]].filter((id): id is string => !!id)
    setFocusRequest({ candidates: [...neighbours.map((id) => byId(deleteId(id))), byId(TITLE_ID), byId(REGION_ID)], after: () => setStatus(t("deleted")) })
  }

  function keep(noteId: string) {
    if (busy) return
    setConfirming(null)
    setFocusRequest({ candidates: [byId(deleteId(noteId))] })
  }

  const limits = (draft: string) => ({ days: String(RETENTION_DAYS.teamNote), length: String(draft.length), max: String(TEAM_NOTE_MAX) })
  /** The poste is named, for screen readers only, when there are several. */
  const submitText = (sending: boolean, role: string | null) =>
    role === null ? t(sending ? "sending" : "submit") : t.rich(sending ? "sendingFor" : "submitFor", { role, sr: srOnly })

  return (
    // Without a box while there is nothing to show: an empty one would widen the page's spacing.
    // It takes focus itself when the notes were turned off meanwhile: nothing else of the card is left.
    // The results are then set without announce(): an empty status, even for a frame, would remove
    // the box (« contents ») and the focus with it.
    <div id={REGION_ID} tabIndex={-1} className={data?.available || status || error ? "scroll-mt-4 focus:outline-none" : "contents"}>
      <p role="status" className={status && status !== t("sending") && status !== t("deleting") ? "mb-2 text-sm text-green-800" : "sr-only"}>{status}</p>
      <p role="alert" lang={langOf(error)} className={error ? "mb-2 text-sm text-red-800" : "sr-only"}>{error}</p>
      {data?.available && (
        <section aria-labelledby={TITLE_ID} className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
          <div>
            <h2 id={TITLE_ID} tabIndex={-1} className="text-sm font-semibold text-gray-900 focus:outline-none">{t("title")}</h2>
            <p className="mt-1 text-sm text-gray-700">{t("intro")}</p>
          </div>
          {data.roles.map((role) => {
            const shiftId = role.writeShiftId
            const draft = shiftId ? drafts[shiftId] ?? "" : ""
            const fieldError = shiftId ? fieldErrors[shiftId] : ""
            const mine = role.notes.filter((n) => n.mine).map((n) => n.id)
            return (
              <div key={role.roleName} className="space-y-3 border-t border-gray-100 pt-3">
                <h3 lang={ownLang} className="break-words text-sm font-semibold text-gray-900">{role.roleName}</h3>
                {role.notes.length === 0 && <p className="text-sm text-gray-700">{t("empty")}</p>}
                {role.notes.length > 0 && (
                  <ul role="list" className="space-y-3">
                    {role.notes.map((note) => {
                      const when = teamNoteWhen(tCommon, note.createdAt, timeZone)
                      const open = confirming === note.id
                      return (
                        <li key={note.id} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                          <p className="break-words text-xs text-gray-700">
                            <span className="font-semibold text-gray-900">{note.mine ? t("you") : note.author ?? t("unnamed")}</span>, <time dateTime={note.createdAt}>{when}</time>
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
                              {t.rich("delete", { when, role: role.roleName, sr: srOnly })}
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
                              <p id={`team-note-confirm-title-${note.id}`} className="text-sm font-medium text-red-800">{t("confirm.question")}</p>
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <button type="button" onClick={() => remove(note, mine)} aria-disabled={busy !== null || undefined} className={DANGER}>{t("confirm.yes")}</button>
                                <button id={`team-note-keep-${note.id}`} type="button" onClick={() => keep(note.id)} aria-disabled={busy !== null || undefined} className={SECONDARY}>{t("confirm.no")}</button>
                              </div>
                              {busy === note.id && <p className="text-xs text-red-800">{t("deleting")}</p>}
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
                      {data.roles.length > 1 ? t.rich("labelFor", { role: role.roleName, sr: srOnly }) : t("label")}
                    </label>
                    <textarea
                      id={`team-note-${shiftId}`}
                      rows={3}
                      maxLength={TEAM_NOTE_MAX}
                      value={draft}
                      readOnly={busy === shiftId}
                      onChange={(e) => setDrafts((d) => ({ ...d, [shiftId]: e.target.value }))}
                      aria-invalid={fieldError ? true : undefined}
                      aria-describedby={`${fieldError ? `team-note-error-${shiftId} ` : ""}team-note-hint-${shiftId}`}
                      className="block w-full min-w-0 rounded-lg border border-gray-500 px-3 py-2 text-base text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    />
                    <p id={`team-note-error-${shiftId}`} role="alert" lang={langOf(fieldError ?? "")} className={fieldError ? "text-sm text-red-800" : "sr-only"}>{fieldError ?? ""}</p>
                    <p id={`team-note-hint-${shiftId}`} className="text-xs text-gray-700">{data.signedAs ? t("hint.signed", { name: data.signedAs, ...limits(draft) }) : t("hint.unsigned", { word, ...limits(draft) })}</p>
                    <button type="submit" aria-disabled={busy !== null || undefined} className={PRIMARY}>{submitText(busy === shiftId, data.roles.length > 1 ? role.roleName : null)}</button>
                  </form>
                ) : (
                  <p className="text-sm text-gray-700">{t("later")}</p>
                )}
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}
