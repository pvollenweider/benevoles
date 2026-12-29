"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { measureEmbedBand } from "@/lib/embed"
import { useEffect, useId, useRef } from "react"
import { canTakeFocus, focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { tabbables, trapTarget } from "@/lib/focus-trap"
import { resolveOpener, trackPointerOpener } from "@/lib/modal-opener"

/** Open dialogs, innermost last: only the topmost one traps Tab and handles Escape. */
const openDialogs: HTMLElement[] = []

type Props = {
  title: string
  /** The close button's name, from the catalogue on a converted page. */
  closeLabel?: string
  onClose: () => void
  children: React.ReactNode
  /** Tailwind classes for the dialog panel (width, height, layout). */
  panelClassName?: string
  /** Element focused on open. Defaults to the first focusable element. */
  initialFocusRef?: React.RefObject<HTMLElement | null>
  /** Set to false to ignore clicks on the backdrop (long forms, dirty state). */
  closeOnBackdrop?: boolean
  /** Id of an element inside the dialog that describes it (aria-describedby). */
  describedBy?: string
  /** "alertdialog" for a confirmation that interrupts the task (its description is read on open). */
  role?: "dialog" | "alertdialog"
  /**
   * A request runs: « Fermer », Escape and the backdrop do nothing. « Fermer » stays focusable
   * (`aria-disabled`), so focus is not lost while it waits.
   */
  busy?: boolean
  /**
   * Used on close instead of the opener, when none was recorded at all (#599): a dialog opened
   * from a deep link or a query param, with nothing pressed to open it — `document.activeElement`
   * was already `<body>` at mount, so there is no opener to resolve. Never overrides a real
   * opener, and never used when a parent already moved focus itself (same rule as the opener).
   */
  fallbackFocusOnClose?: FocusCandidate
}

// Installed when the module loads, before any tap that opens a dialog: under WebKit the opener is
// the last control pressed with a pointer (see modal-opener.ts).
trackPointerOpener()

/**
 * Accessible modal dialog: role="dialog" + aria-modal, labelled by its title,
 * Escape to close, focus trap, focus moved in on open and restored to the
 * opener on close, body scroll locked while open.
 * A second dialog may open over a first (a confirmation, ConfirmActionModal): only the topmost
 * handles keys, and the one below is `inert` while it is open, so browse mode and the rotor do
 * not reach it either (accessibility review of #1146). The two are siblings in the DOM, never
 * nested.
 *
 * Focus (#585): the trap skips hidden, inert and disabled elements and brings focus back in when it
 * is outside the dialog. The opener is the focused element, or the control last pressed with a
 * pointer when WebKit left focus on `<body>` or `<main>`. On close, focus goes back to the opener
 * only if nobody else moved it: a parent that focuses something when the dialog closes wins.
 */
export default function ModalShell({
  title,
  closeLabel = "Fermer",
  onClose,
  children,
  panelClassName = "max-w-lg",
  initialFocusRef,
  role = "dialog",
  closeOnBackdrop = true,
  describedBy,
  busy = false,
  fallbackFocusOnClose,
}: Props) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const pressStartedOnBackdrop = useRef(false)
  const onCloseRef = useRef(onClose)
  const busyRef = useRef(busy)
  const fallbackFocusOnCloseRef = useRef(fallbackFocusOnClose)
  // The dialog below this one, made inert while this one is open.
  const madeInert = useRef<HTMLElement | null>(null)

  useEffect(() => {
    onCloseRef.current = onClose
    busyRef.current = busy
    fallbackFocusOnCloseRef.current = fallbackFocusOnClose
  })

  const requestClose = () => { if (!busy) onClose() }

  // Return focus to the opener on close, and lock body scroll while open.
  // Declared before the focus effect below: effects run in order, so the opener is read before
  // focus moves into the dialog.
  useEffect(() => {
    const opener = resolveOpener(document.activeElement)
    const dialog = dialogRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
      // The dialog below takes focus back: it is no longer inert (before the focus is returned).
      madeInert.current?.removeAttribute("inert")
      madeInert.current = null
      // Only if focus was dropped (the dialog is gone, or WebKit left it on <main>): a parent that
      // moved it on close in a layout effect, or with flushSync then focus, has already run and
      // wins (a passive effect or next-frame focus would run after this, with a brief flash). The
      // dialog.contains clause only matters for StrictMode's simulated unmount in dev.
      const active = document.activeElement
      if (!isFocusDropped(active) && !dialog?.contains(active)) return
      // The opener first when there is one, the caller's fallback otherwise, or when the opener
      // turns out unusable: removed meanwhile (silently skipped, as before), or — #599 — a stale
      // record from a pointer press that opened an entirely different page before a client-side
      // navigation (modal-opener.ts's tracking is document-wide and survives the navigation; the
      // dialog that opens afterwards, e.g. from a deep-linked query param, has no real opener of
      // its own on this page). `focusFirstAvailable` already skips a candidate that can't take
      // focus, so this is exactly "prefer the opener, fall back" in one call.
      focusFirstAvailable(opener ? [opener, fallbackFocusOnCloseRef.current] : [fallbackFocusOnCloseRef.current])
    }
  }, [])

  // Focus trap and Escape. Runs once: onClose is read through a ref so an
  // inline callback in the parent does not re-run this effect on every render.
  useEffect(() => {
    const el = dialogRef.current
    if (!el) return

    // In the embedded sign-up (#948), open in the part of the frame on screen now.
    measureEmbedBand()
    const preferred = initialFocusRef?.current
    const target = canTakeFocus(preferred) ? preferred : tabbables(el)[0]

    const below = openDialogs[openDialogs.length - 1]
    if (below && !below.contains(el) && !below.hasAttribute("inert")) {
      below.setAttribute("inert", "")
      madeInert.current = below
    }
    openDialogs.push(el)
    // Once this dialog is the topmost one: the one below no longer brings a focus back to itself.
    target?.focus()

    function onKeyDown(e: KeyboardEvent) {
      // Only the topmost dialog handles keys: two open dialogs would otherwise fight over focus
      // and one Escape would close both.
      if (openDialogs[openDialogs.length - 1] !== el) return
      if (e.key === "Escape") {
        if (!busyRef.current) onCloseRef.current()
        return
      }
      if (e.key !== "Tab" || !el) return

      // Wrap at either end, and bring back in a focus left outside the dialog (WebKit tap, a click
      // on the dialog's text). With nothing to reach, Tab does nothing.
      const items = tabbables(el)
      const next = trapTarget(el, items, document.activeElement, e.shiftKey)
      if (next || items.length === 0) e.preventDefault()
      next?.focus()
    }

    // Keys pressed inside a frame (an email preview) never reach this page, so Tab leaves a frame
    // that ends the dialog for the page behind it: bring that focus back to the start. The window
    // loses the focus when a frame takes it. Only then, so that nothing else is caught.
    let inFrame = false
    function onWindowBlur() {
      inFrame = document.activeElement instanceof HTMLIFrameElement && !!el?.contains(document.activeElement)
    }
    function onPointerDown() {
      inFrame = false
    }
    function onFocusIn(e: FocusEvent) {
      const left = inFrame
      inFrame = false
      if (!left || !el || openDialogs[openDialogs.length - 1] !== el || el.contains(e.target as Node)) return
      tabbables(el)[0]?.focus()
    }

    document.addEventListener("keydown", onKeyDown)
    document.addEventListener("focusin", onFocusIn)
    document.addEventListener("pointerdown", onPointerDown, true)
    window.addEventListener("blur", onWindowBlur)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.removeEventListener("focusin", onFocusIn)
      document.removeEventListener("pointerdown", onPointerDown, true)
      window.removeEventListener("blur", onWindowBlur)
      const i = openDialogs.lastIndexOf(el)
      if (i !== -1) openDialogs.splice(i, 1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      // The whole window, or in the embedded sign-up (#948) the part of the frame the visitor sees
      // (CSS variables set by EmbedFrame; absent everywhere else, so top 0 and full height).
      className="fixed inset-x-0 top-[var(--embed-view-top,0px)] h-[var(--embed-view-height,100%)] bg-black/40 flex items-center justify-center z-50 p-4"
      // Closes only on a click that started and ended on the backdrop (#1805): a text selection
      // started in a field and released outside the panel no longer closes the dialog.
      onPointerDown={(e) => { pressStartedOnBackdrop.current = e.target === e.currentTarget }}
      onClick={closeOnBackdrop ? (e) => {
        const fromBackdrop = pressStartedOnBackdrop.current && e.target === e.currentTarget
        pressStartedOnBackdrop.current = false
        if (fromBackdrop) requestClose()
      } : undefined}
    >
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        className={`bg-white rounded-2xl p-5 w-full max-h-[calc(var(--embed-view-height,100dvh)*0.85)] overflow-y-auto overscroll-contain ${panelClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">{title}</h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label={closeLabel}
            aria-disabled={busy || undefined}
            className="min-h-11 min-w-11 -mr-2 inline-flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 aria-disabled:opacity-50 aria-disabled:cursor-not-allowed text-xl leading-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
