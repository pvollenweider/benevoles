"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

type Props = {
  /** Rows selected, hidden ones included. */
  selectedCount: number
  /** Selected confirmed people still expected: neither present nor absent. */
  toCheckInCount: number
  /** Selected confirmed people already marked present. */
  toUndoCount: number
  /** Selected confirmed people still expected, the ones an absence can be recorded for (#1141). */
  toMarkAbsentCount: number
  /** Selected confirmed people already marked absent. */
  toUndoAbsentCount: number
  /** Selected confirmed people still present, the ones a departure can be recorded for (#1141). */
  toMarkLeftEarlyCount: number
  /** Selected confirmed people already marked as gone before the end. */
  toUndoLeftEarlyCount: number
  /** Selected confirmed places that count as volunteering (#1929). */
  toMarkOutsideCount: number
  /** Selected confirmed places already marked outside volunteering. */
  toUnmarkOutsideCount: number
  /** Selected confirmed people, the ones a removal applies to. */
  activeCount: number
  /** No selected row has an email: nobody can be made a leader. */
  noneWithEmail: boolean
  /** No selected confirmed row has an email: no link to resend. */
  noActiveWithEmail: boolean
  /** A bulk request is running. */
  busy: boolean
  onPresence: (present: boolean) => void
  onAbsence: (absent: boolean) => void
  onDeparture: (leftEarly: boolean) => void
  onOutsideVolunteering: (outside: boolean) => void
  onMakeResponsible: () => void
  onResendLink: () => void
  onCancelRegistrations: () => void
  onClearSelection: () => void
}

// ── Toolbar of the actions on the current selection ─────────────────────────
export default function BulkActionsBar({
  selectedCount, toCheckInCount, toUndoCount, toMarkAbsentCount, toUndoAbsentCount, toMarkLeftEarlyCount, toUndoLeftEarlyCount, toMarkOutsideCount, toUnmarkOutsideCount, activeCount, noneWithEmail, noActiveWithEmail, busy,
  onPresence, onAbsence, onDeparture, onOutsideVolunteering, onMakeResponsible, onResendLink, onCancelRegistrations, onClearSelection,
}: Props) {
  const t = useTranslations("registrationList")
  // Inert buttons stay focusable (aria-disabled, not disabled): a request starting under the
  // focus does not drop it to the page.
  const noUndo = busy
  const noLeader = busy || noneWithEmail
  const noResend = busy || noActiveWithEmail
  const noCancel = busy || activeCount === 0
  return (
    <div role="group" aria-label={t("bulk.title")} className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex-wrap">
      <span className="text-sm text-blue-900 font-medium">
        {t("bulk.selected", { count: selectedCount })}
      </span>
      <button
        type="button"
        onClick={() => { if (!busy && toCheckInCount > 0) onPresence(true) }}
        aria-disabled={busy || toCheckInCount === 0}
        className={`text-xs text-green-800 border border-green-300 bg-white px-3 py-1.5 rounded-full hover:bg-green-50 transition-colors ${busy || toCheckInCount === 0 ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        {t("bulk.present", { count: toCheckInCount })}
      </button>
      {toUndoCount > 0 && (
        <button
          type="button"
          onClick={() => { if (!noUndo) onPresence(false) }}
          aria-disabled={noUndo}
          className={`text-xs text-gray-700 border border-gray-300 bg-white px-3 py-1.5 rounded-full hover:bg-gray-50 transition-colors ${noUndo ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {t("bulk.undoPresent", { count: toUndoCount })}
        </button>
      )}
      <button
        type="button"
        onClick={() => { if (!busy && toMarkAbsentCount > 0) onAbsence(true) }}
        aria-disabled={busy || toMarkAbsentCount === 0}
        className={`text-xs text-gray-700 border border-gray-300 bg-white px-3 py-1.5 rounded-full hover:bg-gray-50 transition-colors ${busy || toMarkAbsentCount === 0 ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        {t("bulk.absent", { count: toMarkAbsentCount })}
      </button>
      {toUndoAbsentCount > 0 && (
        <button
          type="button"
          onClick={() => { if (!noUndo) onAbsence(false) }}
          aria-disabled={noUndo}
          className={`text-xs text-gray-700 border border-gray-300 bg-white px-3 py-1.5 rounded-full hover:bg-gray-50 transition-colors ${noUndo ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {t("bulk.undoAbsent", { count: toUndoAbsentCount })}
        </button>
      )}
      {/* Departures (#1141): the pair stays adjacent, after the absence pair and before the other
          actions. Both are shown only when they apply, like the undos. */}
      {toMarkLeftEarlyCount > 0 && (
        <button
          type="button"
          onClick={() => { if (!busy && toMarkLeftEarlyCount > 0) onDeparture(true) }}
          aria-disabled={busy || toMarkLeftEarlyCount === 0}
          className={`text-xs text-gray-700 border border-gray-300 bg-white px-3 py-1.5 rounded-full hover:bg-gray-50 transition-colors ${busy || toMarkLeftEarlyCount === 0 ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {t("bulk.leftEarly", { count: toMarkLeftEarlyCount })}
        </button>
      )}
      {toUndoLeftEarlyCount > 0 && (
        <button
          type="button"
          onClick={() => { if (!noUndo) onDeparture(false) }}
          aria-disabled={noUndo}
          className={`text-xs text-gray-700 border border-gray-300 bg-white px-3 py-1.5 rounded-full hover:bg-gray-50 transition-colors ${noUndo ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {t("bulk.undoLeftEarly", { count: toUndoLeftEarlyCount })}
        </button>
      )}
      {/* Outside volunteering (#1929): each button acts on its own part of a mixed selection. */}
      {toMarkOutsideCount > 0 && (
        <button
          type="button"
          onClick={() => { if (!busy) onOutsideVolunteering(true) }}
          aria-disabled={busy}
          className={`text-xs text-gray-700 border border-gray-300 bg-white px-3 py-1.5 rounded-full hover:bg-gray-50 transition-colors ${busy ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {t("bulk.outside", { count: toMarkOutsideCount })}
        </button>
      )}
      {toUnmarkOutsideCount > 0 && (
        <button
          type="button"
          onClick={() => { if (!busy) onOutsideVolunteering(false) }}
          aria-disabled={busy}
          className={`text-xs text-gray-700 border border-gray-300 bg-white px-3 py-1.5 rounded-full hover:bg-gray-50 transition-colors ${busy ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {t("bulk.undoOutside", { count: toUnmarkOutsideCount })}
        </button>
      )}
      <button
        type="button"
        onClick={() => { if (!noLeader) onMakeResponsible() }}
        aria-disabled={noLeader}
        className={`text-xs text-blue-700 border border-blue-300 bg-white px-3 py-1.5 rounded-full hover:bg-blue-50 transition-colors ${noLeader ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        {t("bulk.leader")}
      </button>
      <button
        type="button"
        onClick={() => { if (!noResend) onResendLink() }}
        aria-disabled={noResend}
        className={`text-xs text-blue-700 border border-blue-300 bg-white px-3 py-1.5 rounded-full hover:bg-blue-50 transition-colors ${noResend ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        {t("bulk.resend")}
      </button>
      <button
        type="button"
        onClick={() => { if (!noCancel) onCancelRegistrations() }}
        aria-disabled={noCancel}
        className={`text-xs text-red-600 border border-red-300 bg-white px-3 py-1.5 rounded-full hover:bg-red-50 transition-colors ${noCancel ? "opacity-50 cursor-not-allowed" : ""}`}
      >
        {t("bulk.remove", { count: activeCount })}
      </button>
      <button
        type="button"
        onClick={onClearSelection}
        className="text-xs text-blue-600 hover:text-blue-800 ml-auto"
      >
        {t("bulk.clear")}
      </button>
    </div>
  )
}import { useTranslations } from "next-intl"

