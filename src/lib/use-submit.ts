"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useLocale, useTranslations } from "next-intl"

/**
 * The submit logic every admin form repeats (#380): one request at a time (a ref, so the guard
 * is synchronous), try/catch/finally, the API error shape `{ error }` turned into a
 * sentence, a network sentence when nothing answered, and a `fail(message, field)` that shows the
 * message, remembers which field (by key) it concerns and moves the focus to the element given once the message is in
 * the DOM, so the field is announced with its description.
 *
 * `quiet` (#739, step 4) tells FormStatus not to use its alert: when `fail` moves the focus to the
 * field, the field's description says the error, and the alert would say it a second time. The
 * alert keeps errors about the field that already had the focus, and general errors.
 *
 * `alertShown` (#739, review) lets a repeated alert be emptied without unmounting its box: the
 * message stays in `error` (wrapper and field description unchanged), only the alert span is
 * blanked, then filled again a little later so the browser does not coalesce the two writes.
 */

/** The sentences of messages/fr/workspace/request-errors.json: `network` for a save, `connection` for a request that saves nothing (#1805), `maybeDone` for a write whose answer was lost. */
type Texts = ReturnType<typeof useTranslations<"requestErrors">>

/** A same-task refill may be coalesced by the browser and stay silent; a little later it is a new change. */
const ALERT_REFILL_MS = 100

export type SubmitOutcome<T> = { ok: true; data: T; status: number } | { ok: false; error: string; status: number | null; /** What was refused, when the API names it (`{ error, code }`). */ code?: string; /** The field it is about, when the API names it (`{ error, field }`). */ field?: string }

async function refusalOf(res: Response, fallback: string): Promise<{ error: string; code?: string; field?: string }> {
  const data = await res.json().catch(() => ({}))
  const error = typeof data?.error === "string" && data.error.trim() ? data.error : fallback
  return {
    error,
    ...(typeof data?.code === "string" ? { code: data.code } : {}),
    ...(typeof data?.field === "string" ? { field: data.field } : {}),
  }
}

/** Reads `{ error }` from a failed response, with a fallback. */
export async function errorOf(res: Response, fallback: string): Promise<string> {
  return (await refusalOf(res, fallback)).error
}

/**
 * One request outside the hook, same outcome shape: for components that fire several
 * independent requests (timeline drags, per-role actions) and keep their own busy flags.
 */
export async function requestJson<T = unknown>(t: Texts, request: () => Promise<Response>, fallback = t("generic"), offline: "network" | "connection" = "network"): Promise<SubmitOutcome<T>> {
  try {
    const res = await request()
    if (!res.ok) return { ok: false, error: await errorOf(res, fallback), status: res.status }
    return { ok: true, data: (await res.json().catch(() => ({}))) as T, status: res.status }
  } catch {
    return { ok: false, error: t(offline), status: null }
  }
}

/** `requestJson` with the page's texts: `const requestJson = useRequestJson()`. */
export function useRequestJson() {
  const t = useTranslations("requestErrors")
  return useCallback(<T = unknown>(request: () => Promise<Response>, fallback?: string, offline?: "network" | "connection") => requestJson<T>(t, request, fallback, offline), [t])
}

export function useSubmit() {
  const t = useTranslations("requestErrors")
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<string | null>(null)
  const [quiet, setQuiet] = useState(false)
  // Keeps the visible box while the alert span alone is blanked for a repeated failure.
  const [alertShown, setAlertShown] = useState(true)
  const [status, setStatus] = useState("")
  // Whether the mounted alert already holds text, so a repeat is emptied before being filled again.
  const alertHasTextRef = useRef(false)
  // A refill waits for a later task; a newer failure or a reset must not be overwritten by it.
  const refillRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancelRefill = useCallback(() => {
    if (refillRef.current !== null) {
      clearTimeout(refillRef.current)
      refillRef.current = null
    }
  }, [])

  useEffect(() => cancelRefill, [cancelRefill])

  // The page just changed language (#1981): what was said in the other one goes, and the next send
  // says it again in the new one.
  const locale = useLocale()
  const [saidIn, setSaidIn] = useState(locale)
  if (saidIn !== locale) {
    setSaidIn(locale)
    setError(null)
    setInvalidField(null)
    setStatus("")
  }

  /**
   * Shows an error, with a field and an element to focus when it has one. When the focus moves to
   * that element, the message is its description and stays out of the alert (a); when the field
   * already had the focus (b), when there is no field (c) or no element to focus (d), the alert
   * says it. When the alert already holds text, only its own text is emptied, the field stays
   * marked (a focused field must not lose `aria-invalid` for a moment) and the box stays visible;
   * the span is refilled after a short delay, since a browser may coalesce empty-then-identical
   * text written in the same task and stay silent.
   */
  const fail = useCallback((message: string, field?: string, el?: HTMLElement | null) => {
    cancelRefill()
    const moves = !!el && document.activeElement !== el
    if (moves) {
      flushSync(() => {
        setError(message)
        setInvalidField(field ?? null)
        setQuiet(true)
        setAlertShown(true)
      })
      alertHasTextRef.current = false
      el.focus()
      // Focus refused (hidden field, read-only page): the alert says it after all.
      if (document.activeElement !== el) {
        flushSync(() => setQuiet(false))
        alertHasTextRef.current = true
      }
      return
    }
    const showInAlert = () => {
      flushSync(() => {
        setError(message)
        setInvalidField(field ?? null)
        setQuiet(false)
        setAlertShown(true)
      })
      alertHasTextRef.current = true
    }
    if (alertHasTextRef.current) {
      // Keep `error` and `invalidField`: the wrapper stays visible and the field stays described.
      setAlertShown(false)
      alertHasTextRef.current = false
      refillRef.current = setTimeout(() => {
        refillRef.current = null
        showInAlert()
      }, ALERT_REFILL_MS)
      return
    }
    showInAlert()
  }, [cancelRefill])

  const reset = useCallback(() => {
    cancelRefill()
    alertHasTextRef.current = false
    setError(null)
    setInvalidField(null)
    setQuiet(false)
    setAlertShown(true)
    setStatus("")
  }, [cancelRefill])

  /** For `aria-invalid`: only the field the error is about, by its key (refs can't be read during render). */
  const isInvalid = useCallback((field: string) => (invalidField === field ? true : undefined), [invalidField])

  /**
   * Runs the request once, whatever the clicks. `parse` turns a successful response into data
   * (defaults to JSON); a failed response or a thrown fetch becomes `{ ok: false, error }` and
   * the error is shown unless `silent`.
   */
  const submit = useCallback(async <T = unknown>(
    request: () => Promise<Response>,
    opts: { parse?: (res: Response) => Promise<T>; silent?: boolean; fallback?: string } = {},
  ): Promise<SubmitOutcome<T>> => {
    if (busyRef.current) return { ok: false, error: "", status: null }
    busyRef.current = true
    cancelRefill()
    alertHasTextRef.current = false
    setBusy(true)
    setError(null)
    setInvalidField(null)
    setQuiet(false)
    setAlertShown(true)
    setStatus("")
    try {
      const res = await request()
      if (!res.ok) {
        const refusal = await refusalOf(res, opts.fallback ?? t("generic"))
        if (!opts.silent) { setError(refusal.error); alertHasTextRef.current = true }
        return { ok: false, ...refusal, status: res.status }
      }
      const data = opts.parse ? await opts.parse(res) : ((await res.json().catch(() => ({}))) as T)
      return { ok: true, data, status: res.status }
    } catch {
      if (!opts.silent) { setError(t("network")); alertHasTextRef.current = true }
      return { ok: false, error: t("network"), status: null }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [cancelRefill, t])

  return { submit, busy, error, status, setStatus, fail, reset, isInvalid, invalidField, quiet, alertShown }
}
