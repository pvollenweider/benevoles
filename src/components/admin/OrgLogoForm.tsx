"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useId, useRef, useState } from "react"
import { flushSync } from "react-dom"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import { removeLogoRecap } from "@/lib/action-recap"
import { fitLogo, LOGO_ACCEPT, LOGO_MIN_SIDE, logoFileProblem, type LogoProblem, type OrgLogo } from "@/lib/org-logo"

const BUTTON_FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"

/**
 * The organization's logo (#300), for owners: the current one with its preview, a file field
 * (PNG or JPEG, 2 MB) with a preview of the chosen file before it is sent, and removal behind a
 * confirmation. The logo shown is the one stored, as the server returned it.
 */
export default function OrgLogoForm({ initialLogo, organizationName }: { initialLogo: OrgLogo | null; organizationName: string }) {
  const t = useTranslations("orgSettings")
  const tConfirm = useTranslations("eventConfirmations")
  const refusal = (problem: LogoProblem) => t(`logo.errors.${problem}`, { min: LOGO_MIN_SIDE })
  const [logo, setLogo] = useState<OrgLogo | null>(initialLogo)
  // The chosen file and its preview, a local object URL released when replaced or unmounted.
  const [chosen, setChosen] = useState<{ file: File; url: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const removeRef = useRef<HTMLButtonElement>(null)
  const id = useId()
  const inputId = `${id}-file`
  const hintId = `${id}-hint`
  const errorId = `${id}-error`

  const chosenUrl = useRef<string | null>(null)
  useEffect(() => () => { if (chosenUrl.current) URL.revokeObjectURL(chosenUrl.current) }, [])

  function setFile(next: File | null) {
    if (chosenUrl.current) URL.revokeObjectURL(chosenUrl.current)
    chosenUrl.current = next ? URL.createObjectURL(next) : null
    setChosen(next && chosenUrl.current ? { file: next, url: chosenUrl.current } : null)
  }

  function choose(next: File | null) {
    setStatus("")
    const problem = next ? logoFileProblem(next) : null
    setError(problem && refusal(problem))
    setFile(next && !problem ? next : null)
    // An invalid file is not kept in the field either: submitting then says « choose an image »
    // rather than sending it, and the specific error stays until the next choice.
    if (problem && inputRef.current) inputRef.current.value = ""
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    const file = chosen?.file ?? null
    const problem = logoFileProblem(file)
    if (problem || !file) {
      // Keeps the error of an invalid file just chosen; otherwise asks to choose one.
      setError((prev) => prev ?? refusal(problem ?? "empty"))
      inputRef.current?.focus()
      return
    }
    setLoading(true)
    setError(null)
    setStatus(t("logo.sending"))
    try {
      const res = await fetch("/api/admin/settings/organization/logo", {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setStatus("")
        setError(typeof data?.error === "string" ? data.error : t("logo.sendFailed"))
        inputRef.current?.focus()
        return
      }
      setLogo(data.logo ?? null)
      setFile(null)
      if (inputRef.current) inputRef.current.value = ""
      setStatus(t("logo.saved"))
    } catch {
      setStatus("")
      setError(t("logo.sendOffline"))
      inputRef.current?.focus()
    } finally {
      setLoading(false)
    }
  }

  async function remove() {
    setLoading(true)
    setRemoveError(null)
    try {
      const res = await fetch("/api/admin/settings/organization/logo", { method: "DELETE" })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setRemoveError(typeof data?.error === "string" ? data.error : t("logo.removeFailed"))
        return
      }
      // The remove button goes away with the logo: the focus moves to the file field, after the
      // dialog is gone (its own focus return would find no trigger).
      flushSync(() => {
        setConfirming(false)
        setLogo(null)
        setStatus(t("logo.removed"))
      })
      inputRef.current?.focus()
    } catch {
      setRemoveError(t("logo.removeOffline"))
    } finally {
      setLoading(false)
    }
  }

  const shown = logo ? fitLogo(logo.width, logo.height, 240, 96) : null

  return (
    <section aria-labelledby={`${id}-title`} className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
      <h2 id={`${id}-title`} className="text-sm font-semibold text-gray-900">{t("logo.title")}</h2>
      <p className="text-sm text-gray-700">
        {t("logo.hint")}
      </p>

      {logo && shown ? (
        <figure className="space-y-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- same-origin image already resized server-side */}
          <img
            src={logo.src}
            alt={organizationName}
            width={shown.width}
            height={shown.height}
            className="rounded-lg border border-gray-200 bg-white p-2 box-content"
          />
          <figcaption className="text-xs text-gray-600">{t("logo.current")}</figcaption>
        </figure>
      ) : (
        <p className="text-sm text-gray-700">{t("logo.none")}</p>
      )}

      <form onSubmit={upload} noValidate className="space-y-3">
        <div>
          {/* The browser's own button reads « Choose File / No file chosen »: the input stays, transparent
              over its label (the French button, which shows the focus outline, like a pill radio), and
              the chosen file is said next to it (announced when the picker closes). */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="relative inline-flex items-center min-h-11 sm:min-h-9 cursor-pointer rounded-xl border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-700">
              <span>{logo ? t("logo.replace") : t("logo.choose")}</span>
              <input
                ref={inputRef}
                id={inputId}
                type="file"
                accept={LOGO_ACCEPT}
                onChange={(e) => choose(e.target.files?.[0] ?? null)}
                aria-describedby={`${inputId}-name ${error ? `${errorId} ${hintId}` : hintId}`}
                aria-invalid={error ? true : undefined}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
            <p id={`${inputId}-name`} aria-live="polite" className="text-sm text-gray-700 break-all">{chosen ? chosen.file.name : t("logo.noneChosen")}</p>
          </div>
          <p id={hintId} className="mt-1 text-xs text-gray-600">{t("logo.fileHint")}</p>
          {error && <p id={errorId} role="alert" className="mt-1 text-sm font-medium text-red-700">{error}</p>}
        </div>

        {chosen && (
          <figure className="space-y-1">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview (object URL) of the chosen file */}
            <img src={chosen.url} alt={t("logo.preview")} className="max-h-24 max-w-60 rounded-lg border border-gray-200 bg-white p-2 box-content object-contain" />
            <figcaption className="text-xs text-gray-600">{t("logo.previewHint")}</figcaption>
          </figure>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            aria-disabled={loading || undefined}
            className={`bg-blue-600 text-white rounded-xl px-4 py-2 text-sm font-medium hover:bg-blue-700 transition-colors aria-disabled:opacity-50 ${BUTTON_FOCUS}`}
          >
            {loading && !confirming ? t("logo.uploading") : t("logo.save")}
          </button>
          {logo && (
            <button
              ref={removeRef}
              type="button"
              onClick={() => { setRemoveError(null); setStatus(""); setConfirming(true) }}
              className={`rounded-xl px-4 py-2 text-sm font-medium border border-gray-300 text-red-700 hover:bg-red-50 transition-colors ${BUTTON_FOCUS}`}
            >
              {t("logo.remove")}
            </button>
          )}
        </div>
      </form>
      <p role="status" className={`text-sm font-medium min-h-5 ${loading && !confirming ? "text-gray-800" : "text-green-800"}`}>{status}</p>

      {confirming && (
        <ConfirmActionModal
          recap={removeLogoRecap(tConfirm)}
          busy={loading}
          error={removeError}
          onConfirm={() => void remove()}
          onCancel={() => { setConfirming(false); setRemoveError(null); requestAnimationFrame(() => removeRef.current?.focus()) }}
        />
      )}
    </section>
  )
}
