"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"
import ModalShell from "@/components/admin/ModalShell"
import AvailabilityFields, { type AvailabilityTexts } from "@/components/AvailabilityFields"
import FormStatus from "@/components/FormStatus"
import { useSubmit } from "@/lib/use-submit"
import { MEMBER_NOTES_MAX } from "@/lib/text-limits"
import { parseTags, type Member } from "@/lib/members-list"
import { MEMBER_TAGS_HINT as TAGS_HINT } from "@/lib/role-reservation"
import { AVAILABILITY_NOTE_MAX, AVAILABILITY_PERIODS, type AvailabilityPeriod } from "@/lib/availability"
import type { FocusCandidate } from "@/lib/focus-return"
import RequiredMark from "@/components/RequiredMark"
import { addressCorrected } from "@/lib/member-address-change"
import { memberEditBody } from "@/lib/member-edit-body"
import { EMAIL_REMOVAL_ERROR, EMAIL_REMOVAL_REFUSED, emailRemovalRefused } from "@/lib/member-email-removal"
import { looksLikeEmail } from "@/lib/email-format"


type Texts = ReturnType<typeof useTranslations<"memberForm">>
type FieldKey = "firstName" | "lastName" | "email"

/** The optional availability, in the organisers' words (the volunteers' form has its own). */
const availabilityTexts = (t: Texts, tShared: ReturnType<typeof useTranslations<"organiserCommon">>): AvailabilityTexts => ({
  usually: t("availability.usually"),
  optional: t("availability.optional"),
  period: Object.fromEntries(AVAILABILITY_PERIODS.map((p) => [p.id, tShared(`periods.${p.id}`)])) as Record<AvailabilityPeriod, string>,
  except: t("availability.except"),
  exceptHint: (length) => t("availability.exceptHint", { count: length, max: String(AVAILABILITY_NOTE_MAX) }),
})

/** The checks a member form makes before sending; returns the first problem, with its field. */
function memberProblem(t: Texts, v: { firstName: string; lastName: string; email: string; savedEmail?: string | null }): { field: FieldKey; message: string } | null {
  if (!v.firstName.trim()) return { field: "firstName", message: t("problems.firstName") }
  if (!v.lastName.trim()) return { field: "lastName", message: t("problems.lastName") }
  if (emailRemovalRefused(v.savedEmail, v.email)) return { field: "email", message: EMAIL_REMOVAL_ERROR }
  if (v.email.trim() && !looksLikeEmail(v.email.trim())) return { field: "email", message: t("problems.email") }
  return null
}

/** The API's 400/409 talk about the address (duplicate, invalid); mark it. */
const fieldForStatus = (status: number | null): FieldKey | undefined => (status === 400 || status === 409 ? "email" : undefined)

export function EditMemberModal({ member, onClose, onSaved, fallbackFocusOnClose }: { member: Member; onClose: () => void; onSaved: () => void; fallbackFocusOnClose?: FocusCandidate }) {
  const tShared = useTranslations("organiserCommon")
  const t = useTranslations("memberForm")
  const [firstName, setFirstName] = useState(member.firstName)
  const [lastName, setLastName] = useState(member.lastName)
  const [email, setEmail] = useState(member.email ?? "")
  const [phone, setPhone] = useState(member.phone ?? "")
  const [tags, setTags] = useState(member.tags.join(", "))
  const [notes, setNotes] = useState(member.notes ?? "")
  const [availability, setAvailability] = useState<{ periods: AvailabilityPeriod[]; note: string }>({
    periods: (member.availabilityPeriods ?? []) as AvailabilityPeriod[], note: member.availabilityNote ?? "",
  })
  const [active, setActive] = useState(member.active)
  const activeId = useId()
  const errorId = useId()
  const firstNameRef = useRef<HTMLInputElement>(null)
  const lastNameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  // Only called from handlers, never during render.
  const elementFor = (f: FieldKey) => (f === "firstName" ? firstNameRef : f === "lastName" ? lastNameRef : emailRef).current
  const { submit, busy, error, fail, isInvalid, quiet, alertShown } = useSubmit()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const problem = memberProblem(t, { firstName, lastName, email, savedEmail: member.email })
    if (problem) { fail(problem.message, problem.field, elementFor(problem.field)); return }
    const outcome = await submit(() => fetch(`/api/admin/members/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(memberEditBody({
        firstName, lastName, email, phone, tags: parseTags(tags), notes, active,
        availabilityPeriods: availability.periods, availabilityNote: availability.note,
      })),
    }), { silent: true, fallback: t("edit.failed") })
    if (!outcome.ok) { const f = fieldForStatus(outcome.status); fail(outcome.error, f, f ? elementFor(f) : null); return }
    onSaved()
  }

  return (
    <ModalShell title={t("edit.title")} busy={busy} onClose={() => { if (!busy) onClose() }} fallbackFocusOnClose={fallbackFocusOnClose}>
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <p aria-hidden="true" className="text-xs text-gray-600">{t("required")}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("firstName")} required value={firstName} onChange={setFirstName} inputRef={firstNameRef} invalid={isInvalid("firstName")} errorId={errorId} autoComplete="off" />
          <Field label={t("lastName")} required value={lastName} onChange={setLastName} inputRef={lastNameRef} invalid={isInvalid("lastName")} errorId={errorId} autoComplete="off" />
        </div>
        <Field
          label={t("email")} type="email" value={email} onChange={setEmail} inputRef={emailRef} invalid={isInvalid("email")} errorId={errorId} autoComplete="off"
          liveHint
          hint={emailRemovalRefused(member.email, email) ? EMAIL_REMOVAL_REFUSED
            : looksLikeEmail(email.trim()) && addressCorrected(member.email, email) ? t("linksRenewed") : undefined}
        />
        <Field label={t("phone")} type="tel" value={phone} onChange={setPhone} autoComplete="off" />
        <Field label={t("tags")} value={tags} onChange={setTags} placeholder={t("edit.tagsHint")} hint={TAGS_HINT} />
        <Field label={t("notes")} value={notes} onChange={setNotes} multiline maxLength={MEMBER_NOTES_MAX} />
        <AvailabilityFields periods={availability.periods} note={availability.note} onChange={setAvailability} texts={availabilityTexts(t, tShared)} />
        <div className="flex items-center gap-2">
          <input id={activeId} type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4" />
          <label htmlFor={activeId} className="text-sm text-gray-700">{t("active")}</label>
        </div>
        <FormStatus error={error} errorId={errorId} quiet={quiet} alertShown={alertShown} />
        <Actions busy={busy} onClose={onClose} label={t("edit.save")} />
      </form>
    </ModalShell>
  )
}

export function AddMemberModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const tShared = useTranslations("organiserCommon")
  const t = useTranslations("memberForm")
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [tags, setTags] = useState("")
  const [availability, setAvailability] = useState<{ periods: AvailabilityPeriod[]; note: string }>({ periods: [], note: "" })
  const errorId = useId()
  const firstNameRef = useRef<HTMLInputElement>(null)
  const lastNameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  // Only called from handlers, never during render.
  const elementFor = (f: FieldKey) => (f === "firstName" ? firstNameRef : f === "lastName" ? lastNameRef : emailRef).current
  const { submit, busy, error, fail, isInvalid, quiet, alertShown } = useSubmit()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const problem = memberProblem(t, { firstName, lastName, email })
    if (problem) { fail(problem.message, problem.field, elementFor(problem.field)); return }
    const outcome = await submit(() => fetch("/api/admin/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        tags: parseTags(tags),
        availabilityPeriods: availability.periods,
        availabilityNote: availability.note.trim() || null,
      }),
    }), { silent: true, fallback: t("add.failed") })
    if (!outcome.ok) { const f = fieldForStatus(outcome.status); fail(outcome.error, f, f ? elementFor(f) : null); return }
    onCreated()
    onClose()
  }

  return (
    <ModalShell title={t("add.title")} busy={busy} onClose={() => { if (!busy) onClose() }}>
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <p aria-hidden="true" className="text-xs text-gray-600">{t("required")}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("firstName")} required value={firstName} onChange={setFirstName} inputRef={firstNameRef} invalid={isInvalid("firstName")} errorId={errorId} autoComplete="off" />
          <Field label={t("lastName")} required value={lastName} onChange={setLastName} inputRef={lastNameRef} invalid={isInvalid("lastName")} errorId={errorId} autoComplete="off" />
        </div>
        <Field label={t("email")} type="email" value={email} onChange={setEmail} inputRef={emailRef} invalid={isInvalid("email")} errorId={errorId} autoComplete="off" />
        <Field label={t("phone")} type="tel" value={phone} onChange={setPhone} autoComplete="off" />
        <Field label={t("tags")} value={tags} onChange={setTags} placeholder={t("add.tagsHint")} hint={TAGS_HINT} />
        <AvailabilityFields periods={availability.periods} note={availability.note} onChange={setAvailability} texts={availabilityTexts(t, tShared)} />
        <FormStatus error={error} errorId={errorId} quiet={quiet} alertShown={alertShown} />
        <Actions busy={busy} onClose={onClose} label={t("add.create")} />
      </form>
    </ModalShell>
  )
}

function Actions({ busy, onClose, label }: { busy: boolean; onClose: () => void; label: string }) {
  const t = useTranslations("memberForm")
  return (
    <div className="flex justify-end gap-2 pt-2">
      <button type="button" onClick={() => { if (!busy) onClose() }} aria-disabled={busy || undefined} className="text-sm px-4 py-2 text-gray-700 hover:text-gray-900 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        {t("cancel")}
      </button>
      <button
        type="submit"
        aria-disabled={busy || undefined}
        className={`bg-blue-600 text-white text-sm px-4 py-2 rounded-xl font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${busy ? "opacity-80 cursor-wait" : ""}`}
      >
        {busy ? t("saving") : label}
      </button>
    </div>
  )
}

function Field({
  label, value, onChange, type = "text", required = false, placeholder, multiline = false, inputRef, invalid, errorId, autoComplete, hint, liveHint = false, maxLength,
}: {
  maxLength?: number
  label: string
  /** A short help line under the field, read with it (aria-describedby). */
  hint?: string
  /**
   * The hint appears while typing: its container stays mounted as a polite status, so a screen
   * reader announces it once when it appears (not on each keystroke), not only on focus.
   */
  liveHint?: boolean
  value: string
  onChange: (v: string) => void
  type?: string
  required?: boolean
  placeholder?: string
  multiline?: boolean
  inputRef?: React.RefObject<HTMLInputElement | null>
  invalid?: true
  errorId?: string
  autoComplete?: string
}) {
  const id = useId()
  const cls = "w-full border border-gray-500 rounded-lg px-3 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
  return (
    <div>
      <label htmlFor={id} className="block text-sm text-gray-700 mb-1">
        {label}{required && <RequiredMark />}
      </label>
      {multiline ? (
        <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} rows={3} className={cls} />
      ) : (
        <input
          id={id}
          ref={inputRef}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          aria-invalid={invalid}
          aria-describedby={[hint || liveHint ? `${id}-hint` : null, invalid && errorId ? errorId : null].filter(Boolean).join(" ") || undefined}
          className={cls}
        />
      )}
      {liveHint
        ? <p id={`${id}-hint`} role="status" className={hint ? "text-xs text-gray-600 mt-1" : "text-xs text-gray-600"}>{hint ?? ""}</p>
        : hint && <p id={`${id}-hint`} className="text-xs text-gray-600 mt-1">{hint}</p>}
    </div>
  )
}
