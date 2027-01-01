"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { useEffect, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import ModalShell from "./ModalShell"
import { announce } from "@/lib/announce"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { mergeFailureMessage } from "@/lib/form-errors"

type Texts = ReturnType<typeof useTranslations<"memberMerge">>
type MergeableField = "firstName" | "lastName" | "email" | "phone" | "birthDate" | "availabilityNote"

type FieldDiff = { field: MergeableField; keepValue: string | number | null; absorbValue: string | number | null; differs: boolean }

type Conflict =
  | { kind: "same_shift"; shiftId: string; shiftLabel: string; blocking: boolean; resolvedBy: "rank" | "choice" | null }
  | { kind: "overlap"; shiftIds: [string, string]; labels: [string, string] }
  | { kind: "role_limit"; roleName: string; limit: number; count: number }
  | { kind: "min_age"; shiftId: string; shiftLabel: string; minAge: number; birthDate: string | null }
  | { kind: "reserved_role"; shiftId: string; shiftLabel: string; reservedTags: string[]; memberTags: string[] }
  | { kind: "reserved_answer"; shiftId: string; shiftLabel: string }
  | { kind: "same_question"; questionId: string; eventId: string; blocking: boolean }
  | { kind: "same_event_invite"; eventId: string; blocking: boolean; resolvedBy: "used_first" | "choice" | null }

/** Stable key for a conflict row: its kind plus whichever id it's about. */
function conflictKey(c: Conflict): string {
  if (c.kind === "same_shift" || c.kind === "min_age" || c.kind === "reserved_role" || c.kind === "reserved_answer") return `${c.kind}-${c.shiftId}`
  if (c.kind === "overlap") return `${c.kind}-${c.shiftIds[0]}-${c.shiftIds[1]}`
  if (c.kind === "role_limit") return `${c.kind}-${c.roleName}`
  if (c.kind === "same_question") return `${c.kind}-${c.questionId}`
  return `${c.kind}-${c.eventId}`
}

type Preview = {
  fieldDiffs: FieldDiff[]
  conflicts: Conflict[]
  blocking: Conflict[]
  counts: {
    registrationsByStatus: Record<string, number>
    invites: number
    answers: number
    pushSubscriptionsDropped: number
    deliveryOutcomesReassigned: number
    deliveryOutcomesLeft: number
    sectorLeadersToReview: number
  }
}

type MemberLite = { id: string; firstName: string; lastName: string; email: string | null }
type SearchRow = MemberLite & { active: boolean }

type Choices = {
  fields: Partial<Record<MergeableField, "keep" | "absorb">>
  notesMode?: "keep" | "absorb" | "concatenate"
  answerConflicts: Record<string, "keep" | "absorb">
  inviteConflicts: Record<string, "keep" | "absorb">
  sendLinksToKeptAddress: boolean
}

/** The registration states that have a name in the catalogue. */
const STATUSES = new Set(["active", "waiting", "offered", "requested", "cancelled", "refused", "deleted"])

const emptyChoices = (): Choices => ({ fields: {}, answerConflicts: {}, inviteConflicts: {}, sendLinksToKeptAddress: false })

const fieldValueLabel = (t: Texts, v: string | number | null, field: MergeableField) => {
  if (v === null || v === "") return t("fields.empty")
  if (field === "birthDate" && typeof v === "number") return dateText(new Date(v), currentLocale(), { timeZone: "UTC" })
  return String(v)
}


const RADIO_ROW = "flex items-center gap-2 min-h-6 py-1 text-sm text-gray-800"

export default function MemberMergeFlow({ member, initialOther }: { member: MemberLite; initialOther?: MemberLite }) {
  const tRequest = useTranslations("requestErrors")
  const t = useTranslations("memberMerge")
  const [step, setStep] = useState<"pick" | "preview" | "result">("pick")
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<SearchRow[] | null>(null)
  const [other, setOther] = useState<MemberLite | null>(null)
  const [choices, setChoices] = useState<Choices>(emptyChoices())
  const [preview, setPreview] = useState<Preview | null>(null)
  const [loading, setLoading] = useState(false)
  // The choices the preview on screen was computed for (#1795): the merge sends these, never
  // choices changed since whose preview has not come back yet.
  const [shownChoices, setShownChoices] = useState<Choices | null>(null)
  // Order guard (#1795): only the last preview asked for is applied; an older answer arriving late
  // is dropped.
  const previewSeq = useRef(0)
  const [error, setError] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ counts: Record<string, number>; resend: { sent: number; failed: number } | null } | null>(null)
  const [announcement, setAnnouncement] = useState("")
  const resultHeadingRef = useRef<HTMLHeadingElement>(null)
  const previewHeadingRef = useRef<HTMLHeadingElement>(null)
  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[] } | null>(null)

  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    if (isFocusDropped(active) || document.getElementById("member-merge-panel")?.contains(active)) {
      focusFirstAvailable(focusRequest.candidates)
    }
  }, [focusRequest])

  async function runSearch(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    try {
      const res = await fetch(`/api/admin/members?q=${encodeURIComponent(query)}`)
      if (!res.ok) {
        setError(t("search.failed"))
        return
      }
      const rows = (await res.json()) as SearchRow[]
      const filtered = rows.filter((r) => r.id !== member.id)
      setResults(filtered)
      announce(setAnnouncement, t("search.results", { count: filtered.length }))
    } catch {
      setError(t("search.offline"))
    }
  }

  async function pick(candidate: MemberLite) {
    const start = emptyChoices()
    setOther(candidate)
    setChoices(start)
    await loadPreview(candidate, start, { initial: true })
  }

  // `?with=<otherId>` (#601, from a « Doublons possibles » pair): the server page already
  // validated the candidate (same organization, not a tombstone, not `member` itself) before
  // passing it in, so this starts the flow exactly where picking it by hand would have — same
  // preview-heading focus and single announcement, see `pick`/`loadPreview` above. Runs once.
  const initialOtherHandledRef = useRef(false)
  useEffect(() => {
    if (initialOther && !initialOtherHandledRef.current) {
      initialOtherHandledRef.current = true
      void pick(initialOther)
    }
    // Runs once on mount (guarded by the ref above) for the `initialOther` this render started
    // with; `pick` itself is intentionally not a dependency, it would re-run the effect every
    // render otherwise since it's redefined each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOther?.id])

  async function loadPreview(otherMember: MemberLite, c: Choices, opts: { initial?: boolean } = {}) {
    const seq = ++previewSeq.current
    const stale = () => seq !== previewSeq.current
    setLoading(true)
    setError(null)
    announce(setAnnouncement, t("preview.updating"))
    try {
      const res = await fetch(`/api/admin/members/${member.id}/merge-preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otherId: otherMember.id, choices: c }),
      })
      const body = await res.json()
      if (stale()) return
      if (!res.ok) {
        const message = body.error ?? t("preview.failed")
        setError(message)
        setPreview(null)
        setShownChoices(null)
        announce(setAnnouncement, message)
        return
      }
      setPreview(body.preview)
      setShownChoices(c)
      setStep("preview")
      if (opts.initial) {
        announce(setAnnouncement, t("preview.said", { firstName: otherMember.firstName, lastName: otherMember.lastName }))
        setFocusRequest({ candidates: [() => previewHeadingRef.current] })
      } else {
        announce(setAnnouncement, t("preview.updated"))
      }
    } catch {
      if (stale()) return
      setError(t("offline"))
      announce(setAnnouncement, t("offline"))
    } finally {
      if (!stale()) setLoading(false)
    }
  }

  function updateChoices(next: Choices) {
    setChoices(next)
    if (other) void loadPreview(other, next)
  }

  async function confirmMerge() {
    if (!other || busy || !shownChoices || previewPending) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/members/${member.id}/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otherId: other.id, choices: shownChoices }),
      })
      // A server error page is not JSON: read it as a server error, never as a cut connection.
      const body = await res.json().catch(() => null)
      if (!res.ok || !body) {
        setError(mergeFailureMessage(t, tRequest, res.status, body))
        setConfirmOpen(false)
        return
      }
      setResult({ counts: body.counts, resend: body.resend })
      setConfirmOpen(false)
      setStep("result")
      announce(setAnnouncement, t("result.said", { firstName: other.firstName, lastName: other.lastName, firstName2: member.firstName, lastName2: member.lastName }))
      setFocusRequest({ candidates: [() => resultHeadingRef.current] })
    } catch {
      setError(t("confirm.offline"))
      setConfirmOpen(false)
    } finally {
      setBusy(false)
    }
  }

  function closeConfirm() {
    if (busy) return
    setConfirmOpen(false)
  }

  function openConfirm() {
    if (blockingUnresolved > 0 || previewPending) return
    setConfirmOpen(true)
  }

  const blockingUnresolved = preview?.blocking.length ?? 0
  // The preview on screen is not yet the one of the current choices (#1795): on its way, or its
  // update failed (then a retry is offered).
  const previewPending = loading || shownChoices !== choices
  const previewFailed = !loading && shownChoices !== choices

  return (
    <div id="member-merge-panel" className="space-y-6 max-w-2xl">
      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>

      {step === "pick" && (
        <section aria-labelledby="pick-heading" className="space-y-4">
          <h2 id="pick-heading" className="text-lg font-semibold text-gray-900">{t("search.title")}</h2>
          <p className="text-sm text-gray-700">
            {t.rich("search.intro", { firstName: member.firstName, lastName: member.lastName, strong: (chunks) => <strong>{chunks}</strong> })}
          </p>
          {error && (
            <p role="alert" className="rounded-lg border border-red-400 bg-red-50 px-4 py-2 text-sm text-red-900">{error}</p>
          )}
          <form onSubmit={runSearch} className="flex gap-2">
            <label htmlFor="merge-search" className="sr-only">{t("search.region")}</label>
            <input
              id="merge-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search.label")}
              className="flex-1 rounded-lg border border-gray-500 px-3 py-2 text-sm"
            />
            <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              {t("search.button")}
            </button>
          </form>
          {results && (
            <ul className="space-y-2">
              {results.length === 0 && <li className="text-sm text-gray-700">{t("search.none")}</li>}
              {results.map((r) => (
                <li key={r.id} className="flex items-center justify-between rounded-xl border border-gray-300 px-4 py-2">
                  <span className="text-sm text-gray-900">{r.firstName} {r.lastName}{r.email ? `, ${r.email}` : ""}{r.active ? "" : t("search.inactive")}</span>
                  <button
                    type="button"
                    onClick={() => pick(r)}
                    className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                  >
                    {t.rich("search.choose", { firstName: r.firstName, lastName: r.lastName, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {step === "preview" && other && preview && (
        <section aria-labelledby="preview-heading" className="space-y-6">
          <h2 id="preview-heading" tabIndex={-1} ref={previewHeadingRef} className="text-lg font-semibold text-gray-900 focus:outline-none">
            {t("preview.heading", { firstName: other.firstName, lastName: other.lastName })}
          </h2>
          {error && (
            <p role="alert" className="rounded-lg border border-red-400 bg-red-50 px-4 py-2 text-sm text-red-900">{error}</p>
          )}
          {loading && <p className="text-sm text-gray-700">{t("preview.updating")}</p>}

          <fieldset className="space-y-3 rounded-xl border border-gray-300 p-4">
            <legend className="px-1 text-sm font-semibold text-gray-900">{t("fields.title")}</legend>
            {preview.fieldDiffs.filter((d) => d.differs).length === 0 && (
              <p className="text-sm text-gray-700">{t("fields.same")}</p>
            )}
            {preview.fieldDiffs.filter((d) => d.differs).map((d) => (
              <fieldset key={d.field} className="space-y-1">
                <legend className="text-sm font-medium text-gray-900">{t(`names.${d.field}`)}</legend>
                {(["keep", "absorb"] as const).map((choice) => (
                  <label key={choice} className={RADIO_ROW}>
                    <input
                      type="radio"
                      name={`field-${d.field}`}
                      checked={(choices.fields[d.field] ?? "keep") === choice}
                      onChange={() => updateChoices({ ...choices, fields: { ...choices.fields, [d.field]: choice } })}
                      className="h-4 w-4"
                    />
                    {choice === "keep"
                      ? t("fields.keep", { value: fieldValueLabel(t, d.keepValue, d.field), firstName: member.firstName, lastName: member.lastName })
                      : t("fields.take", { value: fieldValueLabel(t, d.absorbValue, d.field), firstName: other.firstName, lastName: other.lastName })}
                  </label>
                ))}
              </fieldset>
            ))}
          </fieldset>

          <fieldset className="space-y-1 rounded-xl border border-gray-300 p-4">
            <legend className="px-1 text-sm font-semibold text-gray-900">{t("notes.title")}</legend>
            {(["keep", "absorb", "concatenate"] as const).map((mode) => (
              <label key={mode} className={RADIO_ROW}>
                <input
                  type="radio"
                  name="notes-mode"
                  checked={(choices.notesMode ?? "keep") === mode}
                  onChange={() => updateChoices({ ...choices, notesMode: mode })}
                  className="h-4 w-4"
                />
                {mode === "keep" && t("notes.keep", { firstName: member.firstName, lastName: member.lastName })}
                {mode === "absorb" && t("notes.take", { firstName: other.firstName, lastName: other.lastName })}
                {mode === "concatenate" && t("notes.both")}
              </label>
            ))}
          </fieldset>

          <div className="rounded-xl border border-gray-300 p-4">
            <h3 className="text-sm font-semibold text-gray-900">{t("moved.title")}</h3>
            <table className="mt-2 w-full text-sm text-gray-800">
              <caption className="sr-only">{t("moved.caption")}</caption>
              <thead>
                <tr className="text-left">
                  <th scope="col" className="font-medium">{t("moved.data")}</th>
                  <th scope="col" className="font-medium">{t("moved.count")}</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(preview.counts.registrationsByStatus).map(([status, count]) => (
                  <tr key={status}>
                    <td>{t("moved.registrations", { status: STATUSES.has(status) ? t(`statuses.${status as "active"}`) : status })}</td>
                    <td>{count}</td>
                  </tr>
                ))}
                <tr><td>{t("moved.invites")}</td><td>{preview.counts.invites}</td></tr>
                <tr><td>{t("moved.answers")}</td><td>{preview.counts.answers}</td></tr>
                <tr><td>{t("moved.push")}</td><td>{preview.counts.pushSubscriptionsDropped}</td></tr>
                <tr><td>{t("moved.deliveries")}</td><td>{preview.counts.deliveryOutcomesReassigned}</td></tr>
                {preview.counts.sectorLeadersToReview > 0 && (
                  <tr><td>{t("moved.leaders")}</td><td>{preview.counts.sectorLeadersToReview}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {preview.conflicts.length > 0 && (
            <div className="rounded-xl border border-amber-400 bg-amber-50 p-4">
              <h3 className="text-sm font-semibold text-gray-900">{t("conflicts.title")}</h3>
              <ul className="mt-2 space-y-3 text-sm text-gray-900">
                {preview.conflicts.map((c) => <ConflictItem key={conflictKey(c)} conflict={c} choices={choices} onChange={updateChoices} />)}
              </ul>
            </div>
          )}

          <div>
            <label className={RADIO_ROW}>
              <input
                type="checkbox"
                checked={choices.sendLinksToKeptAddress}
                onChange={(e) => updateChoices({ ...choices, sendLinksToKeptAddress: e.target.checked })}
                className="h-4 w-4"
                aria-describedby="send-links-hint"
              />
              {t("links.label")}
            </label>
            <p id="send-links-hint" className="ml-6 text-xs text-gray-600">
              {t("links.hint", { firstName: member.firstName, lastName: member.lastName })}
            </p>
          </div>

          <div className="rounded-xl border border-gray-400 p-4">
            <h3 className="text-sm font-semibold text-gray-900">{t("summary.title")}</h3>
            <p className="mt-1 text-sm text-gray-800">
              {t("summary.text", { firstName: other.firstName, lastName: other.lastName })}
            </p>
            <button
              type="button"
              onClick={openConfirm}
              aria-disabled={blockingUnresolved > 0 || previewPending || undefined}
              aria-describedby={blockingUnresolved > 0 ? "merge-remaining-conflicts" : previewPending ? "merge-preview-pending" : undefined}
              className="mt-3 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
            >
              {t("confirm.open")}
            </button>
            {blockingUnresolved === 0 && previewPending && (
              <p id="merge-preview-pending" className="mt-2 text-sm text-gray-700">
                {previewFailed ? t("confirm.notUpdated") : t("confirm.wait")}
              </p>
            )}
            {previewFailed && other && (
              <button
                type="button"
                onClick={() => void loadPreview(other, choices)}
                className="mt-2 rounded-lg border border-gray-400 px-3 py-1.5 text-sm font-medium text-gray-900 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                {t("preview.retry")}
              </button>
            )}
            {blockingUnresolved > 0 && (
              <p id="merge-remaining-conflicts" className="mt-2 text-sm text-red-800">
                {t("confirm.left", { count: blockingUnresolved })}
              </p>
            )}
          </div>

          {confirmOpen && (
            <ModalShell title={t("confirm.title")} onClose={closeConfirm} role="alertdialog" busy={busy} describedBy="merge-confirm-desc">
              <p id="merge-confirm-desc" className="text-sm text-gray-800">
                {t("confirm.text", { firstName: other.firstName, lastName: other.lastName, firstName2: member.firstName, lastName2: member.lastName })}
              </p>
              <div className="mt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={closeConfirm}
                  aria-disabled={busy || undefined}
                  className="rounded-lg border border-gray-400 px-4 py-2 text-sm font-medium text-gray-800 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
                >
                  {t("cancel")}
                </button>
                <button
                  type="button"
                  onClick={confirmMerge}
                  aria-disabled={busy || undefined}
                  className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed"
                >
                  {busy ? t("confirm.busy") : t("confirm.title")}
                </button>
              </div>
            </ModalShell>
          )}
        </section>
      )}

      {step === "result" && result && (
        <section aria-labelledby="result-heading" className="space-y-4">
          <h2 id="result-heading" tabIndex={-1} ref={resultHeadingRef} className="text-lg font-semibold text-gray-900 focus:outline-none">
            {t("result.title")}
          </h2>
          <p className="text-sm text-gray-800">
            {t("result.moved", { count: result.counts.registrationsMoved, invites: result.counts.invitesMoved })}
          </p>
          {result.resend && (
            <p className="text-sm text-gray-800">
              {t("result.links", { count: result.resend.sent, failed: result.resend.failed })}
            </p>
          )}
          <Link href={`/admin/members/${member.id}`} className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("result.back", { firstName: member.firstName, lastName: member.lastName })}
          </Link>
        </section>
      )}
    </div>
  )
}

function ConflictItem({ conflict: c, choices, onChange }: { conflict: Conflict; choices: Choices; onChange: (c: Choices) => void }) {
  const t = useTranslations("memberMerge")
  if (c.kind === "same_shift") {
    return <li>{t(c.resolvedBy === "rank" ? "conflicts.sameShiftRank" : "conflicts.sameShift", { shiftLabel: c.shiftLabel })}</li>
  }
  if (c.kind === "overlap") {
    return <li>{t("conflicts.overlap", { first: c.labels[0], second: c.labels[1] })}</li>
  }
  if (c.kind === "role_limit") {
    return <li>{t("conflicts.roleLimit", { roleName: c.roleName, count: c.count, limit: c.limit })}</li>
  }
  if (c.kind === "min_age") {
    return <li>{t("conflicts.minAge", { shiftLabel: c.shiftLabel, minAge: c.minAge })}</li>
  }
  if (c.kind === "reserved_role") {
    return <li>{t("conflicts.reservedTag", { shiftLabel: c.shiftLabel })}</li>
  }
  if (c.kind === "reserved_answer") {
    return <li>{t("conflicts.reservedAnswer", { shiftLabel: c.shiftLabel })}</li>
  }
  if (c.kind === "same_question") {
    return (
      <li>
        <fieldset>
          <legend>{t(c.blocking ? "conflicts.questionRequired" : "conflicts.question")}</legend>
          {(["keep", "absorb"] as const).map((choice) => (
            <label key={choice} className={`mr-4 inline-flex ${RADIO_ROW}`}>
              <input
                type="radio"
                name={`answer-${c.questionId}`}
                checked={choices.answerConflicts[c.questionId] === choice}
                onChange={() => onChange({ ...choices, answerConflicts: { ...choices.answerConflicts, [c.questionId]: choice } })}
              />
              {choice === "keep" ? t("conflicts.keepAnswer") : t("conflicts.takeAnswer")}
            </label>
          ))}
        </fieldset>
      </li>
    )
  }
  // same_event_invite
  return (
    <li>
      <fieldset>
        <legend>
          {t(c.resolvedBy === "used_first" ? "conflicts.inviteUsed" : c.blocking ? "conflicts.inviteRequired" : "conflicts.invite")}
        </legend>
        {c.resolvedBy !== "used_first" && (["keep", "absorb"] as const).map((choice) => (
          <label key={choice} className={`mr-4 inline-flex ${RADIO_ROW}`}>
            <input
              type="radio"
              name={`invite-${c.eventId}`}
              checked={choices.inviteConflicts[c.eventId] === choice}
              onChange={() => onChange({ ...choices, inviteConflicts: { ...choices.inviteConflicts, [c.eventId]: choice } })}
            />
            {choice === "keep" ? t("conflicts.keepInvite") : t("conflicts.takeInvite")}
          </label>
        ))}
      </fieldset>
    </li>
  )
}
