"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useId, useRef, useState } from "react"
import { announce } from "@/lib/announce"
import type { RegistrantWord } from "@/lib/registrant-word"
import { EMBED_DEFAULT_HEIGHT, embedFrameId, embedFrameTitle, embedSnippet, embedUrl } from "@/lib/embed"

const outlineButton =
  "inline-flex items-center min-h-9 text-sm font-medium border border-blue-600 text-blue-700 px-3 py-1.5 rounded-xl hover:bg-blue-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const quietButton =
  "inline-flex items-center min-h-9 text-sm font-medium border border-gray-300 text-gray-800 px-3 py-1.5 rounded-xl hover:bg-gray-100 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"


/**
 * « Intégrer à votre site » (#948), in the event's « Liens à partager » page of a published
 * event: the HTML to paste into the association's own site (an iframe of the embeddable sign-up),
 * for the whole event or one group link (#947), with or without the auto-resize, a copy button,
 * a live preview and short instructions for site builders. Closed by default: a disclosure button.
 */
export default function EventEmbedPanel({ publicUrl, eventTitle, eventSlug, eventKind, registrantWord, groupLinks }: {
  /** The event's public URL (with `?org=` locally). */
  publicUrl: string
  eventTitle: string
  eventSlug: string
  /** The kind of the event (#2049). */
  eventKind?: string
  /** The organisation's word for the people who sign up (#1919). */
  registrantWord?: RegistrantWord
  /** The event's group links, by code and name, to embed one of them instead of the whole event. */
  groupLinks: { code: string; name: string }[]
}) {
  const t = useTranslations("groupLinks")
  const id = useId()
  const [open, setOpen] = useState(false)
  const [groupCode, setGroupCode] = useState("")
  const [autoResize, setAutoResize] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [message, setMessage] = useState("")
  const [failed, setFailed] = useState(false)
  const codeRef = useRef<HTMLTextAreaElement>(null)

  // A group link deleted meanwhile: back to the whole event.
  const code = groupLinks.some((l) => l.code === groupCode) ? groupCode : ""
  const url = embedUrl(publicUrl, code || null)
  const snippet = embedSnippet({ url, eventTitle, frameId: embedFrameId(eventSlug, code || null), autoResize, word: registrantWord, kind: eventKind })
  const chosenName = groupLinks.find((l) => l.code === code)?.name

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet)
      setFailed(false)
      announce(setMessage, t("embed.copied"))
    } catch {
      codeRef.current?.focus()
      codeRef.current?.select()
      setFailed(true)
      announce(setMessage, t("embed.copyFailed"))
    }
  }

  const contentId = `${id}-content`
  const previewId = `${id}-preview`

  return (
    <div className="space-y-3 border-t border-gray-200 pt-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">{t("embed.title")}</h3>
        <p className="text-sm text-gray-700">
          {t("embed.intro")}
        </p>
      </div>
      <button type="button" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen((o) => !o)} className={outlineButton}>
        {t("embed.code")}
      </button>

      {/* Always there for aria-controls; its content only once opened (no hidden copy of the URL). */}
      <div id={contentId} hidden={!open} className="space-y-3">
        {open && <>
        {groupLinks.length > 0 && (
          <div>
            <label htmlFor={`${id}-group`} className="block text-sm font-medium text-gray-700 mb-1">{t("embed.postes")}</label>
            <select
              id={`${id}-group`}
              value={code}
              onChange={(e) => setGroupCode(e.target.value)}
              className="input w-full sm:w-auto"
            >
              <option value="">{t("embed.all")}</option>
              {groupLinks.map((l) => (
                <option key={l.code} value={l.code}>{t("embed.link", { name: l.name })}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="inline-flex items-center gap-2 text-sm text-gray-800 min-h-9 cursor-pointer">
            <input
              type="checkbox"
              checked={autoResize}
              onChange={(e) => setAutoResize(e.target.checked)}
              aria-describedby={`${id}-resize-hint`}
              className="h-4 w-4 rounded border-gray-500"
            />
            {t("embed.auto")}
          </label>
          <p id={`${id}-resize-hint`} className="text-xs text-gray-600">
            {t("embed.autoHint", { height: String(EMBED_DEFAULT_HEIGHT) })}
          </p>
        </div>

        <div>
          <label htmlFor={`${id}-code`} className="block text-sm font-medium text-gray-700 mb-1">{t("embed.paste")}</label>
          <textarea
            ref={codeRef}
            id={`${id}-code`}
            readOnly
            rows={autoResize ? 9 : 4}
            value={snippet}
            spellCheck={false}
            className="input w-full font-mono text-xs leading-relaxed resize-y"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void copy()} className={outlineButton}>
            {t("embed.copy")}
          </button>
          <button
            type="button"
            aria-expanded={showPreview}
            aria-controls={previewId}
            onClick={() => setShowPreview((p) => !p)}
            className={quietButton}
          >
            {t("embed.preview")}
          </button>
        </div>
        <p role="status" className={message ? `text-sm ${failed ? "text-red-800" : "text-green-800"}` : "sr-only"}>{message}</p>

        <div id={previewId} hidden={!showPreview} className="space-y-1">
          <p className="text-xs text-gray-600">{t("embed.previewReal")}</p>
          {showPreview && (
            <iframe
              src={url}
              title={t(chosenName ? "embed.frameTitleLink" : "embed.frameTitle", { title: embedFrameTitle(eventTitle, registrantWord, eventKind), name: chosenName ?? "" })}
              loading="lazy"
              className="w-full h-[600px] rounded-xl border border-gray-200 bg-white"
            />
          )}
        </div>

        <div>
          <h4 className="text-sm font-medium text-gray-900">{t("embed.how")}</h4>
          <ol className="mt-1 list-decimal pl-5 text-sm text-gray-700 space-y-1">
            <li>{t("embed.step1")}</li>
            <li>{t("embed.step2")}</li>
            <li>{t("embed.step3")}</li>
          </ol>
          <p className="text-xs text-gray-600 mt-1">{t("embed.frame")}</p>
        </div>
        </>}
      </div>
    </div>
  )
}
