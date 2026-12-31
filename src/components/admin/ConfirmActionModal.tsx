"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from "react"
import { flushSync } from "react-dom"
import ModalShell from "@/components/admin/ModalShell"
import type { ActionRecap } from "@/lib/action-recap"
import type { FocusCandidate } from "@/lib/focus-return"

type Challenge = { label: string; expected: string }
type Props = {
  recap: ActionRecap
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
  /** Failure of the last attempt: shown in the dialog, which stays open. */
  error?: string | null
  /** Text the person must type before an irreversible action goes through (e.g. the slug). */
  challenge?: Challenge
  /** Extra fields under the recap (e.g. an optional message), inside the same form. */
  children?: ReactNode
  /**
   * A second way forward, between Cancel and the confirm button (e.g. « Écrire quand même » when
   * the confirm button relaunches): a plain button, never the form's submit.
   */
  secondaryAction?: { label: string; onClick: () => void; busy?: boolean; failed?: boolean }
  /**
   * A warning that appears while the dialog is open (AUTHZ-15: the server says the shift is full or
   * closed). A description added after opening is not read, so it is said once through an alert,
   * and focus goes back to Cancel: a second Enter on the confirm button never overrides unheard.
   */
  lateWarning?: { text: string } | null
  /** Focus target when the opener is gone (a row whose buttons unmount after the action). */
  fallbackFocusOnClose?: FocusCandidate
}

/**
 * Confirmation of a sensitive action (#379): the recap of what is about to happen (people,
 * emails, consequences, logging), Cancel focused first, Confirm styled by the stakes.
 */
export default function ConfirmActionModal({ recap, busy, onConfirm, onCancel, error, challenge, children, secondaryAction, lateWarning, fallbackFocusOnClose }: Props) {
  const t = useTranslations("organiserCommon.confirm")
  const id = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [lateSaid, setLateSaid] = useState("")
  const lateText = useEffectEvent((warning: string) => t.markup("warning", { warning, strong: (chunks) => chunks }))
  // A new object for each refusal: the same text twice is said and focused again.
  useEffect(() => {
    let inner = 0
    if (lateWarning) cancelRef.current?.focus()
    // Cleared first, then set after the focus move, so a screen reader neither drops it nor skips a repeat.
    const outer = requestAnimationFrame(() => {
      setLateSaid("")
      if (lateWarning) inner = requestAnimationFrame(() => setLateSaid(lateText(lateWarning.text)))
    })
    return () => { cancelAnimationFrame(outer); cancelAnimationFrame(inner) }
  }, [lateWarning])
  const challengeRef = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState("")
  const [challengeError, setChallengeError] = useState<string | null>(null)
  const shown = challengeError ?? error ?? null

  function confirm() {
    if (busy) return
    if (challenge && typed.trim() !== challenge.expected) {
      // Cleared then set so the same sentence is voiced again; committed before the focus moves.
      flushSync(() => setChallengeError(null))
      flushSync(() => setChallengeError(t("mismatch", { expected: challenge.expected })))
      challengeRef.current?.focus()
      return
    }
    setChallengeError(null)
    onConfirm()
  }
  return (
    <ModalShell
      title={recap.title}
      busy={busy}
      onClose={() => { if (!busy) onCancel() }}
      initialFocusRef={cancelRef}
      // The error paragraph is always part of the dialog's description, not only once shown: a
      // screen reader then reads it on reopening a dialog that failed before (the failure's own
      // announcement, role="alert" on that paragraph, only fires on change — this covers the case
      // where it was already there when the dialog (re)opens, e.g. a retry attempt's own failure).
      // A recap with a lead sentence or a warning (#516) is described by those only, the rest is
      // read in the dialog's own order; a short recap by its list. Never by the challenge's label:
      // the field's own label already says it.
      describedBy={(recap.lead || recap.warning
        ? [recap.lead ? `${id}-lead` : null, recap.warning ? `${id}-warning` : null, `${id}-error`]
        : [recap.lines.length > 0 ? `${id}-recap` : null, `${id}-error`]
      ).filter(Boolean).join(" ")}
      closeOnBackdrop={false}
      fallbackFocusOnClose={fallbackFocusOnClose}
      role={recap.danger ? "alertdialog" : "dialog"}
    >
      {/* A form so that Enter in the challenge field confirms; Cancel stays a plain button. */}
      <form onSubmit={(e) => { e.preventDefault(); confirm() }} noValidate>
      {recap.lead && <p id={`${id}-lead`} className="text-sm font-medium text-gray-900">{recap.lead}</p>}
      {recap.warning && (
        <p id={`${id}-warning`} className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 forced-colors:border-[CanvasText]">
          {t.rich("warning", { warning: recap.warning, strong: (chunks) => <strong className="font-semibold">{chunks}</strong> })}
        </p>
      )}
      {recap.groups?.map((g) => (
        <div key={g.heading} className="mt-3">
          <p className="text-sm font-semibold text-gray-900">{g.heading}</p>
          <ul className="mt-1 list-disc pl-5 space-y-1 text-sm text-gray-800">
            {g.items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      ))}
      {recap.lines.length > 0 && (
        <ul id={`${id}-recap`} className={`list-disc pl-5 space-y-1 text-sm text-gray-800${recap.lead || recap.warning || recap.groups ? " mt-3" : ""}`}>
          {recap.lines.map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
      {children}
      {challenge && (
        <div className="mt-4">
          <label id={`${id}-challenge-label`} htmlFor={`${id}-challenge`} className="block text-sm text-gray-800 mb-1">{challenge.label}</label>
          <input
            ref={challengeRef}
            id={`${id}-challenge`}
            type="text"
            value={typed}
            onChange={(e) => { setTyped(e.target.value); setChallengeError(null) }}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={challengeError ? true : undefined}
            aria-describedby={`${id}-error`}
            className="w-full border border-gray-500 rounded-lg px-3 py-1.5 text-sm font-mono focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          />
        </div>
      )}
      {/* Always mounted: a warning that appears after opening is voiced once (lateWarning). */}
      <p aria-live="assertive" className="sr-only">{lateSaid}</p>
      {/* Always mounted so that the failure is voiced when it appears. */}
      <p id={`${id}-error`} role="alert" className={shown ? "mt-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2" : "sr-only"}>{shown ?? ""}</p>
      <div className="flex flex-wrap justify-end gap-3 pt-4">
        <button
          ref={cancelRef}
          type="button"
          onClick={() => { if (!busy) onCancel() }}
          aria-disabled={busy || undefined}
          className="min-h-11 text-sm font-medium border border-gray-300 text-gray-800 rounded-xl px-4 py-2 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {recap.cancelLabel ?? t("cancel")}
        </button>
        {secondaryAction && (
          <button
            type="button"
            onClick={() => { if (!busy) secondaryAction.onClick() }}
            aria-disabled={busy || undefined}
            aria-busy={secondaryAction.busy || undefined}
            className="min-h-11 text-sm font-medium border border-blue-600 text-blue-700 rounded-xl px-4 py-2 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {secondaryAction.busy ? t("busy") : secondaryAction.failed ? t("retryNamed", { action: secondaryAction.label }) : secondaryAction.label}
          </button>
        )}
        <button
          type="submit"
          aria-disabled={busy || undefined}
          aria-busy={(busy && !secondaryAction?.busy) || undefined}
          className={`min-h-11 text-sm font-semibold text-white rounded-xl px-4 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${
            recap.danger ? "bg-red-600 hover:bg-red-700 focus-visible:outline-red-700" : "bg-blue-600 hover:bg-blue-700 focus-visible:outline-blue-600"
          } ${busy ? "cursor-wait" : ""}`}
        >
          {/* Busy or failed only when it was the action run: a second action keeps its own state. */}
          {busy && !secondaryAction?.busy ? t("busy") : error && !secondaryAction?.failed ? t("retry") : recap.confirmLabel}
        </button>
        {/* The label change of the focused button isn't reliably voiced: say it once, politely. */}
        <span role="status" className="sr-only">{busy ? t("running") : ""}</span>
      </div>
      </form>
    </ModalShell>
  )
}
