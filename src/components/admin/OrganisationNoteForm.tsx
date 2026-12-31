"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useLayoutEffect, useState } from "react"
import RequiredMark from "@/components/RequiredMark"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { TEAM_NOTE_MAX, teamNoteProblem, type AdminTeamNote } from "@/lib/team-notes"

/**
 * « Écrire un mot à un poste » (#1928) on « Jour J »: the organisers' note, read by the team on its
 * page, never sent. With several postes none is chosen beforehand. Closing keeps the text, and the
 * button says so; a text that could not be saved stays in its field, with the reason linked to it.
 */

const BOX = "poste-note"
const TOGGLE = "poste-note-open"
const FORM = "poste-note-form"
const ROLE = "poste-note-role"
const TEXT = "poste-note-text"
const byId = (id: string) => () => document.getElementById(id)
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const SECONDARY = `min-h-11 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 aria-disabled:opacity-50 ${FOCUS}`
const FIELD = `block w-full min-w-0 rounded-lg border border-gray-500 bg-white px-3 py-2 text-base text-gray-900 ${FOCUS}`

export default function OrganisationNoteForm({ eventId, orgName, postes, onShown }: { eventId: string; orgName: string; postes: string[]; onShown: (note: AdminTeamNote) => void }) {
  const t = useTranslations("dayOf")
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState("")
  const [text, setText] = useState("")
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [errors, setErrors] = useState<{ role?: string; text?: string }>({})
  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; after?: () => void } | null>(null)
  useLayoutEffect(() => {
    if (!focusRequest) return
    // An answer that lands once the person has moved elsewhere on the page leaves them there.
    const active = document.activeElement
    if (isFocusDropped(active) || !!document.getElementById(BOX)?.contains(active)) focusFirstAvailable(focusRequest.candidates)
    focusRequest.after?.()
  }, [focusRequest])

  // The only poste is chosen beforehand, for a new text only: a text written for a poste the page no
  // longer offers (another « Secteur ») never goes to another one without a choice.
  const roleName = postes.includes(chosen) ? chosen : postes.length === 1 && !text.trim() ? postes[0] : ""

  function toggle() {
    if (busy) return
    setStatus("")
    setErrors({})
    setOpen(!open)
    setFocusRequest({ candidates: open ? [byId(TOGGLE)] : [byId(roleName ? TEXT : ROLE)] })
  }

  function fail(field: "role" | "text", message: string) {
    setStatus("")
    setErrors({})
    setFocusRequest({ candidates: [byId(field === "role" ? ROLE : TEXT)], after: () => announce((said) => setErrors({ [field]: said }), message) })
  }

  async function submit() {
    if (busy) return
    if (!roleName) return fail("role", t("note.errors.no_choice"))
    const problem = teamNoteProblem(text)
    if (problem) return fail("text", t(`note.errors.${problem}`, { max: TEAM_NOTE_MAX }))
    setBusy(true)
    setErrors({})
    announce(setStatus, t("note.saving"))
    let answer: { note?: AdminTeamNote; error?: unknown; code?: unknown } | null = null
    let ok = false
    let status = 0
    try {
      const res = await fetch(`/api/admin/events/${encodeURIComponent(eventId)}/team-notes`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ roleName, text }),
      })
      ok = res.ok
      status = res.status
      answer = await res.json().catch(() => null)
    } catch {
      ok = false
    }
    setBusy(false)
    if (!ok || !answer?.note) {
      const code = `note.errors.${answer?.code as "empty"}` as const
      const reason = status >= 500 ? t("note.failed") : t.has(code) ? t(code, { max: TEAM_NOTE_MAX }) : typeof answer?.error === "string" ? answer.error : t("note.failed")
      return fail(answer?.code === "no_poste" ? "role" : "text", reason)
    }
    onShown(answer.note)
    setText("")
    setChosen("")
    setOpen(false)
    setFocusRequest({ candidates: [byId(TOGGLE)], after: () => announce(setStatus, t("note.shown", { role: roleName })) })
  }

  // No poste to write to in this « Secteur »: nothing shown, and the text waits here.
  if (postes.length === 0) return null
  return (
    <div id={BOX} className="space-y-2">
      <button id={TOGGLE} type="button" aria-expanded={open} aria-controls={open ? FORM : undefined} aria-disabled={busy || undefined} onClick={toggle} className={SECONDARY}>
        {!open && text.trim() ? t("note.resume") : t("note.open")}
      </button>
      <p role="status" className={status && status !== t("note.saving") ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      {open && (
        <form id={FORM} aria-labelledby={TOGGLE} noValidate onSubmit={(e) => { e.preventDefault(); void submit() }} className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
          <div className="space-y-1">
            <label htmlFor={ROLE} className="block text-sm font-medium text-gray-900">{t("note.poste")}<RequiredMark /></label>
            <select
              id={ROLE}
              required
              value={roleName}
              onChange={(e) => { if (busy) return; setChosen(e.target.value); setErrors((x) => ({ ...x, role: undefined })) }}
              aria-invalid={errors.role ? true : undefined}
              aria-describedby={errors.role ? `${ROLE}-error` : undefined}
              className={`${FIELD} min-h-11`}
            >
              {(postes.length !== 1 || !roleName) && <option value="">{t("note.choose")}</option>}
              {postes.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            <p id={`${ROLE}-error`} role="alert" className={errors.role ? "text-sm text-red-800" : "sr-only"}>{errors.role ?? ""}</p>
          </div>
          <div className="space-y-1">
            <label htmlFor={TEXT} className="block text-sm font-medium text-gray-900">{t("note.label")}<RequiredMark /></label>
            <textarea
              id={TEXT}
              rows={3}
              required
              value={text}
              readOnly={busy}
              onChange={(e) => { setText(e.target.value); if (roleName) setChosen(roleName) }}
              aria-invalid={errors.text ? true : undefined}
              aria-describedby={`${errors.text ? `${TEXT}-error ` : ""}${TEXT}-hint`}
              className={FIELD}
            />
            <p id={`${TEXT}-error`} role="alert" className={errors.text ? "text-sm text-red-800" : "sr-only"}>{errors.text ?? ""}</p>
            <p id={`${TEXT}-hint`} className="text-xs text-gray-700">{t("note.characters", { hint: t("note.hint", { organisation: orgName }), count: text.length, max: TEAM_NOTE_MAX })}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="submit" aria-disabled={busy || undefined} className={`min-h-11 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 aria-disabled:opacity-50 ${FOCUS}`}>{busy ? t("note.saving") : t("note.submit")}</button>
            <button type="button" onClick={toggle} aria-disabled={busy || undefined} className={SECONDARY}>{t("note.close")}</button>
          </div>
        </form>
      )}
    </div>
  )
}
