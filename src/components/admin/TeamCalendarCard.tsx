"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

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

export const TEAM_CALENDAR_DONE = {
  create: "Adresse de l'agenda créée.",
  renew: "Nouvelle adresse créée : l'ancienne ne fonctionne plus.",
  stop: "Agenda arrêté : son adresse ne fonctionne plus.",
  copied: "Adresse copiée.",
} as const
export const TEAM_CALENDAR_FAILED = "L'opération n'a pas abouti. Réessayez dans un instant."
export const TEAM_CALENDAR_COPY_FAILED = "La copie n'a pas fonctionné : l'adresse est sélectionnée, copiez-la avec le menu ou le raccourci de votre appareil."

/**
 * « Agenda de l'organisation » on « Mon compte » (#1938): the signed-in organiser's own calendar
 * address of every event of the organisation (src/lib/team-calendar.ts). Same shape as the
 * volunteers' « Mon calendrier » card. « Nouvelle adresse » and « Arrêter l'agenda » revoke the
 * current address, so each asks for a second, inline click (no dialog). Focus never falls to the
 * page when a button disappears; one status region speaks the outcomes, one alert region the
 * failures, both outside the disclosure so they speak while it is closed.
 */
export default function TeamCalendarCard({ initialAddress }: { initialAddress: Address | null }) {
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
      if (!res.ok) throw new Error(data?.error || TEAM_CALENDAR_FAILED)
      setAddress(data?.address ?? null)
      setPending(null)
      announce(setStatus, done)
      setFocus(next)
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : TEAM_CALENDAR_FAILED)
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!address) return
    setError("")
    try {
      await navigator.clipboard.writeText(address.https)
      announce(setStatus, TEAM_CALENDAR_DONE.copied)
    } catch {
      if (urlRef.current) window.getSelection()?.selectAllChildren(urlRef.current)
      setError(TEAM_CALENDAR_COPY_FAILED)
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
      <h2 id="team-calendar-title" className="text-sm font-semibold text-gray-900">Agenda de l&apos;organisation</h2>
      <p className="text-sm text-gray-700">
        Tous les événements de l&apos;organisation dans votre agenda (Google Agenda, Apple Calendrier, Outlook) : une entrée par événement et par jour, avec le nombre de places prises. Il se met à jour tout seul et ne contient aucune donnée des bénévoles.
      </p>

      {!address ? (
        <button
          ref={createRef}
          type="button"
          aria-disabled={busy || undefined}
          onClick={() => void send("create", TEAM_CALENDAR_DONE.create, "webcal")}
          className={buttonClass}
        >
          {busy ? "Création…" : "Créer l'adresse de l'agenda"}
        </button>
      ) : (
        <>
          <div>
            <a ref={webcalRef} href={address.webcal} aria-describedby="team-calendar-webcal-hint" className={linkClass}>
              S&apos;abonner avec l&apos;agenda de cet appareil
            </a>
            <p id="team-calendar-webcal-hint" className="text-xs text-gray-600">
              Pour iPhone, iPad, Mac, Outlook ou Thunderbird. Sur un téléphone Android, passez plutôt par Google Agenda, ci-dessous.
            </p>
          </div>

          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-gray-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className="size-1.5 shrink-0 -rotate-45 border-b border-r border-current group-open:rotate-45" />
              Google Agenda ou autre agenda en ligne
            </summary>
            <div className="mt-2 space-y-2">
              <p className="text-sm text-gray-700">
                Sur un ordinateur, ouvrez Google Agenda dans votre navigateur, choisissez « Autres agendas », puis « À partir de l&apos;URL », et collez cette adresse. L&apos;agenda apparaît ensuite aussi sur votre téléphone.
              </p>
              <p className="text-sm text-gray-700">
                Adresse de l&apos;agenda :{" "}
                <span ref={urlRef} id="team-calendar-url" translate="no" className="font-medium text-gray-900 break-all select-all">{address.https}</span>
              </p>
              <p id="team-calendar-keep" className="text-sm text-gray-800">
                Gardez cette adresse pour vous : toute personne qui la connaît voit vos événements et leur remplissage.
              </p>
              <button type="button" onClick={() => void copy()} aria-describedby="team-calendar-keep" className={buttonClass}>
                Copier l&apos;adresse de l&apos;agenda
              </button>
            </div>
          </details>

          {pending ? (
            <div className="space-y-2 rounded-xl border border-gray-300 bg-gray-50 p-3">
              <p className="text-sm text-gray-900">
                {pending === "renew"
                  ? "L'adresse actuelle cessera de fonctionner : les agendas déjà abonnés devront s'abonner à la nouvelle."
                  : "L'adresse cessera de fonctionner et les agendas abonnés ne recevront plus les événements."}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-disabled={busy || undefined}
                  onClick={() => void (pending === "renew" ? send("create", TEAM_CALENDAR_DONE.renew, "webcal") : send("stop", TEAM_CALENDAR_DONE.stop, "create"))}
                  className={dangerClass}
                >
                  {busy ? "Un instant…" : pending === "renew" ? "Confirmer : nouvelle adresse" : "Confirmer : arrêter l'agenda"}
                </button>
                <button ref={cancelRef} type="button" onClick={cancel} className={secondaryClass}>Annuler</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button ref={renewRef} type="button" onClick={() => ask("renew")} className={secondaryClass}>Nouvelle adresse</button>
              <button ref={stopRef} type="button" onClick={() => ask("stop")} className={secondaryClass}>Arrêter l&apos;agenda</button>
            </div>
          )}
        </>
      )}

      <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      <p role="alert" className={error ? "text-sm text-red-800" : "sr-only"}>{error}</p>
    </section>
  )
}
