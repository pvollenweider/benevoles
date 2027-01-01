"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { colon } from "@/i18n/current"
import { useTranslations } from "next-intl"
import { useId, useLayoutEffect, useRef, useState } from "react"
import FormStatus from "@/components/FormStatus"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import ModalShell from "@/components/admin/ModalShell"
import { useSubmit } from "@/lib/use-submit"
import { splitPlaceholders, TEMPLATE_LIMIT, TEMPLATE_NAME_MAX, exampleVariable, shownVariable, unknownVariables, VARIABLES, type VariableName } from "@/lib/message-template"
import { categoryName, OTHER_CATEGORY, TEMPLATE_CATEGORIES } from "@/lib/message-template-category"
import { libraryByCategory, type LibraryTemplate } from "@/lib/message-template-library"
import type { LibraryPreviews } from "@/lib/message-template-preview"
import { MESSAGE_BODY_MAX, MESSAGE_SUBJECT_MAX } from "@/lib/targeted-message"
import RequiredMark from "@/components/RequiredMark"

type Template = { id: string; name: string; category: string; subject: string; body: string }
type Field = "name" | "category" | "subject" | "body"
const EMPTY = { name: "", category: OTHER_CATEGORY, subject: "", body: "" }

/** The subject or a body with each `[à compléter : …]` marked, text included (never colour alone). */
function PlaceholderText({ text }: { text: string }) {
  return (
    <>
      {splitPlaceholders(text).map((part, index) => part.placeholder
        ? <mark key={index} className="bg-amber-200 text-gray-900 font-medium px-0.5 rounded-sm">{part.text}</mark>
        : <span key={index}>{part.text}</span>)}
    </>
  )
}

/**
 * List, create, edit and delete the organisation's message templates (#482), and add one from the
 * ready-made library (#1414). The library is opt-in: nothing is copied until « Ajouter à mes
 * modèles »; each entry shows the email as the volunteer receives it, with sample values.
 */
export default function MessageTemplatesManager({ initialTemplates, libraryPreviews }: { initialTemplates: Template[]; libraryPreviews: LibraryPreviews }) {
  const t = useTranslations("messageTemplates")
  const tVariables = useTranslations("messageVariables")
  const [templates, setTemplates] = useState(initialTemplates)
  const [editing, setEditing] = useState<string | "new" | null>(null)
  const [editingName, setEditingName] = useState("")
  const [form, setForm] = useState(EMPTY)
  const [saved, setSaved] = useState(EMPTY)
  const [pendingDelete, setPendingDelete] = useState<Template | null>(null)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  // The element to focus once React has committed the render that shows it (the added notice):
  // a requestAnimationFrame could run before that render on a slow machine, and focus fell to <body>.
  // A new object per request, so the same target asked twice still moves focus.
  const [focusAfterRender, setFocusAfterRender] = useState<{ target: string } | null>(null)
  useLayoutEffect(() => {
    if (focusAfterRender) document.getElementById(focusAfterRender.target)?.focus()
  }, [focusAfterRender])
  const id = useId()
  const list = useSubmit()
  const editor = useSubmit()
  const library = useSubmit()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const newButtonRef = useRef<HTMLButtonElement>(null)
  const libraryButtonRef = useRef<HTMLButtonElement>(null)
  // What opened the form or the delete dialog: focus returns there.
  const triggerRef = useRef<HTMLElement | null>(null)

  const dirty = form.name !== saved.name || form.category !== saved.category || form.subject !== saved.subject || form.body !== saved.body
  const subjectUnknown = unknownVariables(tVariables, form.subject)
  const bodyUnknown = unknownVariables(tVariables, form.body)

  function open(template: Template | null, trigger: HTMLElement) {
    triggerRef.current = trigger
    editor.reset()
    list.reset()
    const values = template ? { name: template.name, category: template.category, subject: template.subject, body: template.body } : EMPTY
    setEditing(template ? template.id : "new")
    setEditingName(t?.name ?? "")
    setForm(values)
    setSaved(values)
    requestAnimationFrame(() => document.getElementById(`${id}-name`)?.focus())
  }

  function close() {
    setEditing(null)
    requestAnimationFrame(() => (triggerRef.current?.isConnected ? triggerRef.current : newButtonRef.current)?.focus())
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (editor.busy || !editing) return
    const missing: [Field, string] | null = !form.name.trim() ? ["name", t("form.nameMissing")]
      : !form.subject.trim() ? ["subject", t("form.subjectMissing")]
      : !form.body.trim() ? ["body", t("form.bodyMissing")]
      : subjectUnknown.length > 0 ? ["subject", subjectUnknown[0]]
      : bodyUnknown.length > 0 ? ["body", bodyUnknown[0]]
      : null
    if (missing) { editor.fail(missing[1], missing[0], document.getElementById(`${id}-${missing[0]}`)); return }
    const isNew = editing === "new"
    const outcome = await editor.submit<Template>(() => fetch(isNew ? "/api/admin/settings/message-templates" : `/api/admin/settings/message-templates/${editing}`, {
      method: isNew ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    }), { fallback: t("saveFailed") })
    if (!outcome.ok) return
    setTemplates((prev) => (isNew ? [...prev, outcome.data] : prev.map((x) => (x.id === outcome.data.id ? outcome.data : x))).sort((a, b) => a.name.localeCompare(b.name, "fr")))
    list.setStatus(isNew ? t("created", { name: outcome.data.name }) : t("savedNamed", { name: outcome.data.name }))
    close()
  }

  async function remove(template: Template) {
    const outcome = await list.submit(() => fetch(`/api/admin/settings/message-templates/${template.id}`, { method: "DELETE" }), { fallback: t("deletion.failed"), silent: true })
    if (!outcome.ok) return
    setPendingDelete(null)
    if (editing === template.id) setEditing(null)
    setTemplates((prev) => prev.filter((x) => x.id !== template.id))
    list.setStatus(t("deletion.done", { name: template.name }))
    headingRef.current?.focus()
  }

  function openLibrary() {
    list.reset()
    library.reset()
    setPreviewId(null)
    setAdding(null)
    setLibraryOpen(true)
  }

  function closeLibrary() {
    setLibraryOpen(false)
    setPreviewId(null)
    setAdding(null)
    // ModalShell returns focus to « Ajouter des modèles » (or the fallback when it is gone).
    requestAnimationFrame(() => (libraryButtonRef.current?.isConnected ? libraryButtonRef.current : newButtonRef.current)?.focus())
  }

  async function addFromLibrary(entry: LibraryTemplate) {
    if (full || library.busy) return
    setAdding(entry.id)
    const outcome = await library.submit<Template>(() => fetch("/api/admin/settings/message-templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: entry.name, category: entry.category, subject: entry.subject, body: entry.body }),
    }), { fallback: t("library.addFailed") })
    setAdding(null)
    if (!outcome.ok) return
    setTemplates((prev) => [...prev, outcome.data].sort((a, b) => a.name.localeCompare(b.name, "fr")))
    // No status message: the focused « Déjà dans mes modèles : « … » » notice confirms the add, and a
    // second announcement would talk over it. The « Ajouter » button is replaced by the added notice: focus must not fall back to <body>.
    setFocusAfterRender({ target: `${id}-library-added-${entry.id}` })
  }

  const full = templates.length >= TEMPLATE_LIMIT
  // Matching by name: library names are unique and copied exactly; a template written or renamed by
  // the organiser is their own. The state is positive only: worst case, they add a second copy.
  const alreadyAdded = (entry: LibraryTemplate) => templates.some((x) => x.name === entry.name)
  const invalid = (f: Field) => editor.isInvalid(f)
  const describedBy = (f: Field, extra: string) => [extra, editor.invalidField === f ? `${id}-editor-error` : null].filter(Boolean).join(" ")

  return (
    <div className="space-y-4">
      <FormStatus status={list.status} error={pendingDelete ? null : list.error} errorId={`${id}-error`} />
      <section aria-labelledby={`${id}-list`} className="bg-white rounded-2xl border border-gray-200">
        <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
          <h2 id={`${id}-list`} ref={headingRef} tabIndex={-1} className="text-sm font-semibold text-gray-800 focus:outline-none">
            {t("count", { count: templates.length, limit: TEMPLATE_LIMIT })}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              ref={libraryButtonRef}
              type="button"
              onClick={openLibrary}
              className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {t("library.title")}
            </button>
            <button
              ref={newButtonRef}
              type="button"
              onClick={(e) => { if (!full) open(null, e.currentTarget) }}
              aria-disabled={full || undefined}
              aria-describedby={full ? `${id}-full` : undefined}
              className={`text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${full ? "opacity-60 cursor-not-allowed" : ""}`}
            >
              {t("new")}
            </button>
          </div>
        </div>
        {full && <p id={`${id}-full`} className="px-4 py-2 text-xs text-gray-700">{t("full.create", { limit: TEMPLATE_LIMIT })}</p>}
        {templates.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-700">{t("empty")}</p>
        ) : (
          <ul role="list" className="divide-y divide-gray-100">
            {templates.map((template) => (
              <li key={template.id} className="px-4 py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">{template.name}</p>
                  <p className="text-xs text-gray-600"><span className="sr-only">{t("categoryPrefix")} </span>{categoryName(tVariables, template.category || OTHER_CATEGORY)}</p>
                  <p className="text-xs text-gray-700 truncate">{t("subjectLine", { subject: template.subject })}</p>
                </div>
                <div className="flex gap-3 flex-shrink-0">
                  <button type="button" onClick={(e) => open(template, e.currentTarget)} className="text-xs font-medium text-blue-700 hover:text-blue-900 rounded px-1 py-1 min-h-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                    {t.rich("edit", { name: template.name, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                  </button>
                  <button type="button" onClick={(e) => { triggerRef.current = e.currentTarget; list.reset(); setPendingDelete(template) }} className="text-xs font-medium text-red-700 hover:text-red-900 rounded px-1 py-1 min-h-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700">
                    {t.rich("delete", { name: template.name, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {pendingDelete && (
        <ConfirmActionModal
          recap={{
            title: t("deletion.title", { name: pendingDelete.name }),
            lines: [t("deletion.text"), t("deletion.final")],
            confirmLabel: t("deletion.confirm"),
            danger: true,
          }}
          busy={list.busy}
          error={list.error}
          onConfirm={() => void remove(pendingDelete)}
          onCancel={() => { setPendingDelete(null); list.reset(); requestAnimationFrame(() => triggerRef.current?.focus()) }}
        />
      )}

      {editing && (
        <form
          onSubmit={save}
          noValidate
          aria-labelledby={`${id}-form-title`}
          // Escape closes only when nothing would be lost.
          onKeyDown={(e) => { if (e.key === "Escape" && !dirty) { e.stopPropagation(); close() } }}
          className="bg-white rounded-2xl border border-blue-200 p-4 space-y-4"
        >
          <h2 id={`${id}-form-title`} className="text-sm font-semibold text-gray-800">{editing === "new" ? t("new") : t("editTitle", { name: editingName })}</h2>
          <p aria-hidden="true" className="text-xs text-gray-600">{t("form.required")}</p>
          <div>
            <label htmlFor={`${id}-name`} className="block text-sm font-medium text-gray-800 mb-1">{t("form.name")}<RequiredMark /></label>
            <input id={`${id}-name`} type="text" required value={form.name} maxLength={TEMPLATE_NAME_MAX} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} aria-invalid={invalid("name")} aria-describedby={describedBy("name", `${id}-name-hint`)} className="input" />
            <p id={`${id}-name-hint`} className="text-xs text-gray-600 mt-1">{t("form.nameHint")}</p>
          </div>
          <div>
            <label htmlFor={`${id}-category`} className="block text-sm font-medium text-gray-800 mb-1">{t("form.category")}</label>
            <select id={`${id}-category`} value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} aria-describedby={`${id}-category-hint`} className="input">
              {TEMPLATE_CATEGORIES.map((category) => <option key={category} value={category}>{categoryName(tVariables, category)}</option>)}
            </select>
            <p id={`${id}-category-hint`} className="text-xs text-gray-600 mt-1">{t("form.categoryHint")}</p>
          </div>
          <div>
            <label htmlFor={`${id}-subject`} className="block text-sm font-medium text-gray-800 mb-1">{t("form.subject")}<RequiredMark /></label>
            <input id={`${id}-subject`} type="text" required value={form.subject} maxLength={MESSAGE_SUBJECT_MAX} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} aria-invalid={invalid("subject") || (subjectUnknown.length > 0 ? true : undefined)} aria-describedby={describedBy("subject", `${id}-vars${subjectUnknown.length > 0 ? ` ${id}-subject-unknown` : ""}`)} className="input" />
            {subjectUnknown.length > 0 && <p id={`${id}-subject-unknown`} className="text-xs text-red-700 mt-1">{subjectUnknown.join(" ")}</p>}
          </div>
          <div>
            <label htmlFor={`${id}-body`} className="block text-sm font-medium text-gray-800 mb-1">{t("form.body")}<RequiredMark /></label>
            <textarea id={`${id}-body`} rows={7} required value={form.body} maxLength={MESSAGE_BODY_MAX} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} aria-invalid={invalid("body") || (bodyUnknown.length > 0 ? true : undefined)} aria-describedby={describedBy("body", `${id}-vars${bodyUnknown.length > 0 ? ` ${id}-body-unknown` : ""}`)} className="input" />
            {bodyUnknown.length > 0 && <p id={`${id}-body-unknown`} className="text-xs text-red-700 mt-1">{bodyUnknown.join(" ")}</p>}
          </div>
          <div id={`${id}-vars`} className="text-xs text-gray-700">
            <p className="font-medium">{t.rich("variables.intro", { example: exampleVariable(), code: (chunks) => <code>{chunks}</code> })}</p>
            <ul role="list" className="mt-1 space-y-0.5">
              {(Object.keys(VARIABLES) as VariableName[]).map((k) => <li key={k}><code>{shownVariable(k)}</code>{colon()}{tVariables(`names.${VARIABLES[k]}`)}</li>)}
            </ul>
            <p className="mt-1">{t.rich("variables.braces", { open: "{{", close: "}}", code: (chunks) => <code>{chunks}</code> })}</p>
            <p className="mt-1">{t.rich("variables.toFill", { code: (chunks) => <code>{chunks}</code> })}</p>
          </div>
          <FormStatus error={editor.error} errorId={`${id}-editor-error`} quiet={editor.quiet} alertShown={editor.alertShown} />
          <div className="flex gap-3">
            <button type="submit" aria-disabled={editor.busy || undefined} className={`bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${editor.busy ? "opacity-60 cursor-wait" : ""}`}>
              {editor.busy ? t("saving") : t("save")}
            </button>
            <button type="button" onClick={close} className="text-sm text-gray-700 px-3 py-2 rounded hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("cancel")}</button>
          </div>
        </form>
      )}

      {libraryOpen && (
        <ModalShell title={t("library.title")} onClose={closeLibrary} panelClassName="max-w-3xl" closeOnBackdrop={false} describedBy={`${id}-library-intro`} busy={library.busy}>
          <div className="space-y-4">
            <p id={`${id}-library-intro`} className="text-sm text-gray-700">
              {t("library.intro")}
            </p>
            <p className="text-xs text-gray-700">
              {t.rich("library.toFill", { mark: (chunks) => <mark className="bg-amber-200 text-gray-900 font-medium px-0.5 rounded-sm">{chunks}</mark> })}
            </p>
            <FormStatus status={library.status} error={library.error} errorId={`${id}-library-error`} />
            {full && <p id={`${id}-library-full`} className="text-sm text-gray-800 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2">{t("full.add", { limit: TEMPLATE_LIMIT })}</p>}
            <div className="space-y-6">
              {libraryByCategory().map((group) => (
                <div key={group.category}>
                  <h3 className="text-sm font-semibold text-gray-900">{categoryName(tVariables, group.category)}</h3>
                  <ul role="list" className="mt-2 space-y-2">
                    {group.templates.map((entry) => {
                      const added = alreadyAdded(entry)
                      const previewOpen = previewId === entry.id
                      const preview = previewOpen ? libraryPreviews[entry.id] : null
                      return (
                        <li key={entry.id} className="border border-gray-200 rounded-xl p-3 bg-gray-50">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="text-sm font-medium text-gray-900">{entry.name}</h4>
                              <p className="text-xs text-gray-600">{tVariables(`audiences.${entry.audience}`)}</p>
                              <p className="text-xs text-gray-700 mt-1">{t("subjectLabel")} <PlaceholderText text={entry.subject} /></p>
                            </div>
                            {added ? (
                              <p
                                id={`${id}-library-added-${entry.id}`}
                                tabIndex={-1}
                                className="text-xs font-medium text-gray-700 rounded px-1 py-1 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                              >
                                {t.rich("library.added", { name: entry.name, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                              </p>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void addFromLibrary(entry)}
                                aria-disabled={full || library.busy || undefined}
                                aria-describedby={full ? `${id}-library-full` : undefined}
                                className={`text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${full || library.busy ? "opacity-60 cursor-not-allowed" : ""}`}
                              >
                                {t.rich(adding === entry.id ? "library.adding" : "library.add", { name: entry.name, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            aria-expanded={previewOpen}
                            aria-controls={`${id}-library-preview-${entry.id}`}
                            onClick={() => setPreviewId(previewOpen ? null : entry.id)}
                            className="mt-2 min-h-6 inline-flex items-center text-xs font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                          >
                            {t.rich("library.preview", { name: entry.name, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                          </button>
                          <div id={`${id}-library-preview-${entry.id}`} hidden={!previewOpen} className="mt-2 space-y-2">
                            {preview && (
                              <>
                                <p className="text-sm"><span className="font-medium">{t("subjectLabel")}</span> <PlaceholderText text={preview.subject} /></p>
                                <iframe title={t("library.previewFrame", { name: entry.name })} sandbox="" srcDoc={preview.html} className="w-full h-80 border border-gray-200 rounded-lg bg-white" />
                              </>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </ModalShell>
      )}
    </div>
  )
}
