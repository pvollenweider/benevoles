"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useId, useRef, useState } from "react"
import FormStatus from "@/components/FormStatus"
import { useSubmit } from "@/lib/use-submit"
import { planSummary, type ImportPlan } from "@/lib/member-import-plan"
import ModalShell from "../ModalShell"

type Analysis = {
  plan: ImportPlan
  fileHash: string
  planHash: string
  detectedColumns: Record<string, string | null>
  totalParsed: number
}

type Result = {
  created: number
  updated: number
  skipped: number
  errors: { line: number; reason: string }[]
  totalParsed: number
}

const COLUMNS = ["firstName", "lastName", "email", "phone", "tags"] as const

/**
 * Member import in two steps (#464): the file is analysed without writing anything, the admin reads
 * what will happen, then confirms. The confirm sends the same file back with the preview's hashes.
 */
export default function ImportModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const t = useTranslations("memberImport")
  const [file, setFile] = useState<File | null>(null)
  const [onDuplicate, setOnDuplicate] = useState<"skip" | "update">("skip")
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const id = useId()
  const [notice, setNotice] = useState<string | null>(null)
  const summaryRef = useRef<HTMLParagraphElement>(null)
  const resultRef = useRef<HTMLParagraphElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const backToForm = useRef(false)
  const { submit: run, busy, error, status, setStatus, fail, reset, quiet, alertShown } = useSubmit()

  // Each step starts on its summary sentence, so it is read first; « Retour » goes back to the file.
  useEffect(() => {
    if (analysis) summaryRef.current?.focus()
    else if (backToForm.current) { backToForm.current = false; fileRef.current?.focus() }
  }, [analysis])
  useEffect(() => { if (result) resultRef.current?.focus() }, [result])

  function formData(extra: Record<string, string> = {}) {
    const fd = new FormData()
    fd.append("file", file!)
    fd.append("onDuplicate", onDuplicate)
    for (const [k, v] of Object.entries(extra)) fd.append(k, v)
    return fd
  }

  async function analyse(e: React.FormEvent) {
    e.preventDefault()
    if (!file) { fail(t("chooseFirst"), "file", document.getElementById(`${id}-file`)); return }
    const outcome = await run<Analysis>(() => {
      setStatus(t("analysing"))
      return fetch("/api/admin/members/import/preview", { method: "POST", body: formData() })
    }, { fallback: t("analyseFailed") })
    setStatus("")
    if (outcome.ok) { setNotice(null); setAnalysis(outcome.data) }
  }

  async function confirm() {
    if (!analysis) return
    let refreshed: Analysis | null = null
    setNotice(null)
    const outcome = await run<Result>(async () => {
      setStatus(t("importing"))
      const res = await fetch("/api/admin/members/import", { method: "POST", body: formData({ fileHash: analysis.fileHash, planHash: analysis.planHash }) })
      // Members changed since the analysis: the server sends the up-to-date preview to check again.
      if (res.status === 409) refreshed = ((await res.clone().json().catch(() => ({}))) as { preview?: Analysis }).preview ?? null
      return res
    }, { fallback: t("importFailed") })
    setStatus("")
    if (outcome.ok) setResult(outcome.data)
    // One announcement: the reason is read with the refreshed summary, not in a separate alert.
    else if (refreshed) { reset(); setNotice(outcome.error); setAnalysis(refreshed) }
  }

  function back() {
    if (busy) return
    reset()
    setNotice(null)
    backToForm.current = true
    setAnalysis(null)
  }

  // The member list is refreshed however the dialog is closed once something was imported.
  const close = () => { if (busy) return; if (result) onImported(); onClose() }
  const busyCls = busy ? "opacity-60 cursor-not-allowed" : ""
  const toWrite = analysis ? analysis.plan.counts.create + analysis.plan.counts.update : 0

  return (
    <ModalShell title={t("title")} busy={busy} onClose={close} closeOnBackdrop={!analysis} panelClassName={analysis && !result ? "max-w-3xl" : "max-w-lg"}>
      {result ? (
        <div className="space-y-4">
          <p ref={resultRef} tabIndex={-1} className="bg-green-50 border border-green-200 rounded-xl p-3 text-sm text-green-800 focus:outline-none focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-green-600">
            {t.rich("done", { created: result.created, updated: result.updated, skipped: result.skipped, count: result.totalParsed, strong: (chunks) => <strong>{chunks}</strong> })}
          </p>
          {result.errors.length > 0 && <ErrorsTable errors={result.errors} caption={t("errors.caption", { count: result.errors.length })} />}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={close}
              className="bg-blue-600 text-white text-sm px-4 py-2 rounded-xl font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {t("close")}
            </button>
          </div>
        </div>
      ) : analysis ? (
        <div className="space-y-4">
          <p ref={summaryRef} tabIndex={-1} className="text-sm text-gray-900 focus:outline-none focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-600 rounded">
            {notice && <span className="block font-medium text-red-700 mb-1">{notice}</span>}
            <strong>{t("plan.intro")}</strong> {planSummary(analysis.plan.counts)}
          </p>
          <dl className="text-sm text-gray-700 space-y-1">
            {analysis.plan.newTags.length > 0 && (
              <div><dt className="inline font-medium">{t("plan.newTags")} </dt><dd className="inline">{analysis.plan.newTags.join(", ")}</dd></div>
            )}
            {analysis.plan.reusedTags.length > 0 && (
              <div><dt className="inline font-medium">{t("plan.knownTags")} </dt><dd className="inline">{analysis.plan.reusedTags.join(", ")}</dd></div>
            )}
            <div>
              <dt className="inline font-medium">{t("plan.columns")} </dt>
              <dd className="inline">
                {Object.entries(analysis.detectedColumns).map(([k, v]) => {
                  const known = COLUMNS.find((c) => c === k)
                  const column = known ? t(`columns.${known}`) : k
                  return v ? t("plan.column", { column, name: v }) : t("plan.columnMissing", { column })
                }).join(", ")}
              </dd>
            </div>
          </dl>
          {analysis.plan.errors.length > 0 && <ErrorsTable errors={analysis.plan.errors} caption={t("plan.errors", { count: analysis.plan.errors.length })} />}
          {analysis.plan.lines.length > 0 && (
            <div role="region" aria-labelledby={`${id}-lines-caption`} tabIndex={0} className="max-h-64 overflow-auto rounded-xl border border-gray-200 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-600">
              <table className="w-full text-sm">
                <caption id={`${id}-lines-caption`} className="text-left font-medium text-gray-900 px-3 py-2">{t("plan.members", { count: analysis.plan.lines.length })}</caption>
                <thead className="bg-gray-50 text-gray-700 sticky top-0">
                  <tr>
                    <th scope="col" className="text-left font-medium px-3 py-1.5">{t("table.line")}</th>
                    <th scope="col" className="text-left font-medium px-3 py-1.5">{t("table.name")}</th>
                    <th scope="col" className="text-left font-medium px-3 py-1.5">{t("table.email")}</th>
                    <th scope="col" className="text-left font-medium px-3 py-1.5">{t("table.tags")}</th>
                    <th scope="col" className="text-left font-medium px-3 py-1.5">{t("table.action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.plan.lines.map((l) => (
                    <tr key={l.line} className="border-t border-gray-100">
                      <td className="px-3 py-1.5 tabular-nums text-gray-700">{l.line}</td>
                      <th scope="row" className="px-3 py-1.5 text-left font-normal text-gray-900">{`${l.firstName} ${l.lastName}`.trim() || l.email || t("table.lineNumber", { line: l.line })}</th>
                      <td className="px-3 py-1.5 text-gray-700 break-all">{l.email ?? <None />}</td>
                      <td className="px-3 py-1.5 text-gray-700">{l.tags.length > 0 ? l.tags.join(", ") : <None />}</td>
                      <td className="px-3 py-1.5 text-gray-900">{t(`actions.${l.action}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <FormStatus status={status} error={error} errorId={`${id}-error`} quiet={quiet} alertShown={alertShown} />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={back} aria-disabled={busy || undefined} className={`text-sm px-4 py-2 text-gray-700 hover:text-gray-900 ${busyCls}`}>
              {t("back")}
            </button>
            {toWrite > 0 ? (
              <button
                type="button"
                onClick={confirm}
                aria-disabled={busy || undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                className={`bg-blue-600 text-white text-sm px-4 py-2 rounded-xl font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${busy ? "opacity-80 cursor-wait" : ""}`}
              >
                {busy ? t("importing") : t("import", { count: toWrite })}
              </button>
            ) : (
              <p className="text-sm text-gray-700 self-center">{t("nothing")}</p>
            )}
          </div>
        </div>
      ) : null}
      {/* Stays mounted under the preview, so « Retour » finds the chosen file and options again. */}
      {!result && (
        <form onSubmit={analyse} hidden={!!analysis} className="space-y-4">
          <div>
            {/* The browser's own file button reads « Choose File / No file chosen » in English: the
                input stays, transparent over its label (a French button that shows the focus
                outline, like a pill radio; a direct tap reaches the input, also with VoiceOver on
                iOS), and the chosen file is said next to it (announced when the picker closes). */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <label className="relative inline-flex items-center min-h-11 sm:min-h-9 cursor-pointer rounded-xl border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-blue-600">
                <span>{t("file.label")}</span>
                <input
                  ref={fileRef}
                  id={`${id}-file`}
                  type="file"
                  accept=".csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  aria-describedby={`${error ? `${id}-error ` : ""}${id}-file-name ${id}-file-help`}
                  aria-invalid={error && !file ? true : undefined}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
              <p id={`${id}-file-name`} aria-live="polite" className="text-sm text-gray-700 break-all">{file ? file.name : t("file.none")}</p>
            </div>
            <p id={`${id}-file-help`} className="text-xs text-gray-600 mt-1">
              {t("file.hint")}
            </p>
          </div>
          <fieldset>
            <legend className="block text-sm text-gray-700 mb-1">{t("existing.title")}</legend>
            <div className="flex gap-3">
              <label className="text-sm text-gray-700 flex items-center gap-1.5">
                <input type="radio" name={`${id}-dup`} checked={onDuplicate === "skip"} onChange={() => setOnDuplicate("skip")} />
                {t("existing.skip")}
              </label>
              <label className="text-sm text-gray-700 flex items-center gap-1.5">
                <input type="radio" name={`${id}-dup`} checked={onDuplicate === "update"} onChange={() => setOnDuplicate("update")} />
                {t("existing.update")}
              </label>
            </div>
          </fieldset>
          {!analysis && <FormStatus status={status} error={error} errorId={`${id}-error`} quiet={quiet} alertShown={alertShown} />}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} aria-disabled={busy || undefined} className={`text-sm px-4 py-2 text-gray-600 hover:text-gray-900 ${busyCls}`}>
              {t("cancel")}
            </button>
            <button
              type="submit"
              aria-disabled={busy || undefined}
              className={`bg-blue-600 text-white text-sm px-4 py-2 rounded-xl font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${busy ? "opacity-80 cursor-wait" : ""}`}
            >
              {busy ? t("analysing") : t("analyse")}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  )
}

function ErrorsTable({ errors, caption }: { errors: { line: number; reason: string }[]; caption: string }) {
  const t = useTranslations("memberImport")
  const id = useId()
  return (
    <div role="region" aria-labelledby={`${id}-caption`} tabIndex={0} className="max-h-48 overflow-auto rounded-xl border border-orange-200 bg-orange-50 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-orange-600">
      <table className="w-full text-sm text-orange-950">
        <caption id={`${id}-caption`} className="text-left font-medium px-3 py-2">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="text-left font-medium px-3 py-1">{t("table.line")}</th>
            <th scope="col" className="text-left font-medium px-3 py-1">{t("errors.reason")}</th>
          </tr>
        </thead>
        <tbody>
          {errors.map((e, i) => (
            <tr key={`${e.line}-${i}`} className="border-t border-orange-200">
              <th scope="row" className="px-3 py-1 text-left font-normal tabular-nums">{e.line > 0 ? e.line : <None />}</th>
              <td className="px-3 py-1">{e.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** An empty cell, read as « aucun » rather than silence. */
function None() {
  const t = useTranslations("memberImport")
  return <><span aria-hidden="true">—</span><span className="sr-only">{t("none")}</span></>
}
