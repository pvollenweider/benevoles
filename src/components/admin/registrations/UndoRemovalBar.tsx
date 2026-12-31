"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useId, useRef, type RefObject } from "react"
import { statusBoxClass } from "@/lib/status-message"

export type HoldReason = "focus" | "pointer"

type Props = {
  /** How many removals are waiting for the end of the window. */
  count: number
  secondsLeft: number
  /** « Annuler le retrait »: the parent moves the focus there when a removal starts. */
  undoButtonRef: RefObject<HTMLButtonElement | null>
  onUndo: () => void
  onRemoveNow: () => void
  /** The focus or the pointer is on the bar: the countdown waits (WCAG 2.2.1). */
  onHold: (reason: HoldReason) => void
  onRelease: (reason: HoldReason) => void
}

// ── Undo window of a bulk removal (#379) ────────────────────────────────────
export default function UndoRemovalBar({ count, secondsLeft, undoButtonRef, onUndo, onRemoveNow, onHold, onRelease }: Props) {
  const t = useTranslations("registrationList")
  const undoBarRef = useRef<HTMLDivElement>(null)
  const undoTextId = useId()
  return (
    <div
      ref={undoBarRef}
      onFocus={() => onHold("focus")}
      onBlur={(e) => { if (!undoBarRef.current?.contains(e.relatedTarget as Node | null)) onRelease("focus") }}
      onPointerEnter={() => onHold("pointer")}
      onPointerLeave={() => onRelease("pointer")}
      className={`${statusBoxClass("warning")} flex flex-wrap items-center gap-x-3 gap-y-1`}
    >
      <span id={undoTextId}>
        {t.rich("undo.pending", { count, seconds: String(secondsLeft), span: (chunks) => <span role="timer">{chunks}</span> })}
      </span>
      <button
        ref={undoButtonRef}
        type="button"
        onClick={onUndo}
        aria-describedby={undoTextId}
        className="font-medium text-blue-800 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        {t("undo.cancel")}
      </button>
      <button
        type="button"
        onClick={onRemoveNow}
        aria-describedby={undoTextId}
        className="text-gray-700 underline underline-offset-2 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        {t("undo.now")}
      </button>
    </div>
  )
}
