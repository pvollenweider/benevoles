"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { announce } from "@/lib/announce"

type Address = { https: string; webcal: string }
type Pending = "renew" | "stop" | null
type Focus = "webcal" | "create" | "cancel" | "renew" | "stop" | null

const linkClass =
  "inline-flex min-h-11 items-center text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
const buttonClass =
  "inline-flex min-h-11 items-center text-sm font-medium border border-blue-600 text-blue-700 px-3 rounded-xl hover:bg-blue-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 aria-disabled:opacity-60 aria-disabled:cursor-wait"
const secondaryClass =
  "inline-flex min-h-11 items-center text-sm font-medium border border-gray-400 text-gray-800 px-3 rounded-xl hover:bg-gray-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 aria-disabled:opacity-60 aria-disabled:cursor-wait"
const dangerClass =
  "inline-flex min-h-11 items-center text-sm font-medium bg-red-700 hover:bg-red-800 text-white px-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 aria-disabled:opacity-60 aria-disabled:cursor-wait"

/**
 * « Agenda de l'organisation » on « Mon compte » (#1938): the signed-in organiser's own calendar
 * address of every event of the organisation (src/lib/team-calendar.ts). Same shape as the
 * volunteers' « Mon calendrier » card. « Nouvelle adresse » and « Arrêter l'agenda » revoke the
 * current address, so each asks for a second, inline click (no dialog). Focus never falls to the
 * page when a button disappears; one status region speaks the outcomes, one alert region the
 * failures, both outside the disclosure so they speak while it is closed.
 */
export default function TeamCalendarCard({ initialAddress }: { initialAddress: Address | null }) {
  const t = useTranslations("teamCalendar")
  const [address, setAddress] = useState<Address | null>(initialAddress)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending>(null)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")
  // The element to focus once the next render has put it on the page (a button that replaced
  // the one just clicked), read and cleared after each render.
  const focusNext = useRef<Focus>(null)
  const webcalRef = useRef<HTMLAnchorElement>(null)
  const createRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const renewRef = useRef<HTMLButtonElement>(null)
  const stopRef = useRef<HTMLButtonElement>(null)
  const urlRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    const el = { webcal: webcalRef, create: createRef, cancel: cancelRef, renew: renewRef, stop: stopRef }[target].current
    el?.focus()
  })

  const setFocus = (target: Focus) => {
    focusNext.current = target
  }

  async function send(action: "create" | "stop", done: string, next: Focus) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/admin/account/calendar-feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      const data = (await res.json().catch(() => null)) as { address?: Address | null; error?: string } | null
      if (!res.ok) throw new Error(data?.error || t("failed"))
      setAddress(data?.address ?? null)
      setPending(null)
      announce(setStatus, done)
      setFocus(next)
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : t("failed"))
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!address) return
    setError("")
    try {
      await navigator.clipboard.writeText(address.https)
      announce(setStatus, t("done.copied"))
    } catch {
      if (urlRef.current) window.getSelection()?.selectAllChildren(urlRef.current)
      setError(t("copyFailed"))
    }
  }

  function ask(which: "renew" | "stop") {
    setPending(which)
    setFocus("cancel")
  }

  function cancel() {
    const from = pending
    setPending(null)
    if (from) setFocus(from)
  }

  return (
    <section
      aria-labelledby="team-calendar-title"
      className="bg-white rounded-2xl border border-gray-200 p-6 space-y-3"
      onKeyDown={(e) => {
        if (e.key === "Escape" && pending) {
          e.preventDefault()
          cancel()
        }
      }}
    >
      <h2 id="team-calendar-title" className="text-sm font-semibold text-gray-900">{t("title")}</h2>
      <p className="text-sm text-gray-700">
        {t("intro")}
      </p>

      {!address ? (
        <button
          ref={createRef}
          type="button"
          aria-disabled={busy || undefined}
          onClick={() => void send("create", t("done.create"), "webcal")}
          className={buttonClass}
        >
          {busy ? t("creating") : t("create")}
        </button>
      ) : (
        <>
          <div>
            <a ref={webcalRef} href={address.webcal} aria-describedby="team-calendar-webcal-hint" className={linkClass}>
              {t("subscribe")}
            </a>
            <p id="team-calendar-webcal-hint" className="text-xs text-gray-600">
              {t("subscribeHint")}
            </p>
          </div>

          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className="size-1.5 shrink-0 -rotate-45 border-b border-r border-current group-open:rotate-45" />
              {t("online.title")}
            </summary>
            <div className="mt-2 space-y-2">
              <p className="text-sm text-gray-700">
                {t("online.text")}
              </p>
              <p className="text-sm text-gray-700">
                {t.rich("online.address", { https: address.https, span: (chunks) => <span ref={urlRef} id="team-calendar-url" translate="no" className="font-medium text-gray-900 break-all select-all">{chunks}</span> })}
              </p>
              <p id="team-calendar-keep" className="text-sm text-gray-800">
                {t("online.keep")}
              </p>
              <button type="button" onClick={() => void copy()} aria-describedby="team-calendar-keep" className={buttonClass}>
                {t("online.copy")}
              </button>
            </div>
          </details>

          {pending ? (
            <div className="space-y-2 rounded-xl border border-gray-300 bg-gray-50 p-3">
              <p className="text-sm text-gray-900">
                {pending === "renew"
                  ? t("renew.warning")
                  : t("stop.warning")}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-disabled={busy || undefined}
                  onClick={() => void (pending === "renew" ? send("create", t("done.renew"), "webcal") : send("stop", t("done.stop"), "create"))}
                  className={dangerClass}
                >
                  {busy ? t("busy") : pending === "renew" ? t("renew.confirm") : t("stop.confirm")}
                </button>
                <button ref={cancelRef} type="button" onClick={cancel} className={secondaryClass}>{t("cancel")}</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button ref={renewRef} type="button" onClick={() => ask("renew")} className={secondaryClass}>{t("renew.open")}</button>
              <button ref={stopRef} type="button" onClick={() => ask("stop")} className={secondaryClass}>{t("stop.open")}</button>
            </div>
          )}
        </>
      )}

      <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      <p role="alert" className={error ? "text-sm text-red-800" : "sr-only"}>{error}</p>
    </section>
  )
}
