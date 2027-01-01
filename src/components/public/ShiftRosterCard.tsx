"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { flushSync } from "react-dom"
import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { refusalOf } from "@/i18n/refusal"
import { replyText } from "@/i18n/reply"
import { useRegistrantWord } from "@/components/public/RegistrantWordContext"
import { useRef, useState } from "react"
import { fmtRange } from "@/lib/gantt-utils"
import { announce } from "@/lib/announce"
import {
  ROSTER_NOTICE_VERSION, rosterEventHref, savedVisibility, type RosterAction, type RosterViewerState, type RosterVisibility, type ShiftRosterEntry,
} from "@/lib/shift-roster"
import { ROSTER_DOC_LINKS, rosterNameParts } from "@/lib/shift-roster-text"
import { RosterName } from "./RosterName"
import RosterVisibilityChoice from "./RosterVisibilityChoice"
import { requireTokenPath } from "@/lib/token-path"

/** What GET /api/public/registrations/[token]/roster answers (#1068). */
export type RosterData =
  | { available: false }
  | { available: true; displayName: string | null; state: RosterViewerState; shifts: ShiftRosterEntry[] }

const CHOICE_ID = "roster-visibility"
const WIDEN_ID = "roster-widen"
/** The refusals the card has its own text for (messages/fr/personal/shift-roster.json, `error`). */
const REFUSALS = ["closed", "minor", "failed"] as const

/** A printed text and its spoken form, each read once (the printed one hidden from screen readers). */
function Spoken({ printed, spoken }: { printed: string; spoken: string }) {
  if (printed === spoken) return <>{printed}</>
  return (
    <>
      <span aria-hidden="true">{printed}</span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}

/**
 * « Qui est inscrit » (#1068), on the personal page: the viewer's own confirmed shifts, each with
 * the other confirmed volunteers who chose to show their name, then how many others are there
 * without it (a number from the server, nothing else), and a link to the event page where
 * « Voir qui est inscrit » shows every shift. Then the volunteer's own choice, « Visibilité »: the
 * sign-up form's two radios, the saved one checked (none while a choice waits), and « Enregistrer »:
 * arrow keys select a radio, so selecting alone must never give the consent. A name shown under the
 * first text (confirmed volunteers only) is offered the wider audience by a button, after which
 * focus moves back to the choice. The page loads the data with its own and
 * renders nothing while the event has no roster. The result is said by the card's status line, a
 * failure by its alert, both mounted from the first render.
 */
export default function ShiftRosterCard({ token, data, beginChange, eventPageUrl }: {
  token: string
  data: Extract<RosterData, { available: true }>
  /** Called when a change is sent; returns what applies its answer (a no-op if the page moved on since). */
  beginChange: () => (next: RosterData) => void
  /** The event's public page, while published: the link to the other shifts. */
  eventPageUrl?: string | null
}) {
  const t = useTranslations("shiftRoster")
  const tReplies = useTranslations("replies")
  const tFields = useTranslations("signupFields")
  /** On what the association named, and on a sentence of the server. */
  const ownLang = frenchLang(useLocale())
  const word = useRegistrantWord()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState("")
  const [failure, setFailure] = useState("")
  // What is selected and not saved yet; null = the saved choice.
  const [picked, setPicked] = useState<RosterVisibility | null>(null)
  const saved = savedVisibility(data.state)
  const choice = picked ?? saved
  const missing = failure === t("error.choice")
  /** The failure is a sentence of the server the card has no text for: French. */
  const [frenchFailure, setFrenchFailure] = useState(false)
  const group = useRef<HTMLFormElement>(null)

  async function change(action: RosterAction) {
    if (busy || data.state === "minor") return
    const visible = action !== "hide"
    setBusy(true)
    setFailure("")
    setStatus("")
    const apply = beginChange()
    let next: RosterData | null = null
    let refusal: ReturnType<typeof refusalOf<(typeof REFUSALS)[number]>> = { code: "failed" }
    let said: ReturnType<typeof replyText> = null
    try {
      const res = await fetch(requireTokenPath("/api/public/registrations", token, "/roster"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        // The text this card shows (#1068): its audience is the one stored with the choice.
        body: JSON.stringify({ visible, noticeVersion: ROSTER_NOTICE_VERSION }),
      })
      const body = await res.json().catch(() => null)
      if (res.ok && body && typeof body.available === "boolean") next = body as RosterData
      else if (res.status !== 500) {
        refusal = refusalOf(body, REFUSALS, "failed")
        said = "french" in refusal ? replyText(body, tReplies) : null
      }
    } catch {
      // No answer: the text says to check the connection.
    }
    setBusy(false)
    if (next) {
      announce(setStatus, t(`done.${action}`))
      apply(next)
      setPicked(null)
      // The button unmounts with its state: focus to the choice.
      if (action === "widen") requestAnimationFrame(() => group.current?.querySelector<HTMLInputElement>("input:checked")?.focus())
    } else {
      setFrenchFailure(!!said?.french)
      announce(setFailure, said?.text ?? t(`error.${"code" in refusal ? refusal.code : "failed"}`))
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!choice) {
      // On the field before the focus lands on it: read with the radio, not after.
      flushSync(() => { setStatus(""); setFailure(t("error.choice")) })
      group.current?.querySelector<HTMLInputElement>("input")?.focus()
      return
    }
    if (choice === saved) {
      setFailure("")
      announce(setStatus, t("unchanged"))
      return
    }
    void change(choice === "name" ? "show" : "hide")
  }

  /** « Aline, initiale M »: « M. » alone is read « Monsieur » by French voices. */
  function spokenName(name: string): string {
    const parts = rosterNameParts(name)
    return parts ? t("spokenName", parts) : name
  }

  const mine = data.shifts.filter((s) => s.own)

  return (
    <section id="roster-title-region" aria-labelledby="roster-title" className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <h2 id="roster-title" className="text-sm font-semibold text-gray-900">{t("title")}</h2>

      {mine.length === 0 && <p className="text-sm text-gray-600">{t("none")}</p>}
      {mine.map((shift) => {
        // Shift dates are calendar days at midnight UTC: read them in UTC, whatever the visitor's zone.
        // Printed short (« jeu. 22 oct. »), spoken whole: « jeu. » alone is read as a word.
        const day = new Date(shift.date)
        const shortDate = dateText(day, "fr", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })
        const longDate = dateText(day, "fr", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
        // After the list, not a list item: the list's count stays the number of people named.
        const others = shift.othersCount > 0 && t(shift.names.length > 0 ? "othersAfterNames" : "othersAlone", { count: shift.othersCount, word })
        return (
          <div key={shift.shiftId}>
            <h3 className="text-sm text-gray-900 break-words">
              <span lang={ownLang} className="font-semibold">{shift.label}</span>{" "}
              <span className="text-gray-600">· <Spoken printed={shortDate} spoken={longDate} /> · <span className="whitespace-nowrap">{fmtRange(shift.startTime, shift.endTime)}</span></span>
            </h3>
            {shift.names.length > 0 && (
              <ul role="list" className="mt-1 space-y-0.5 text-sm text-gray-700">
                {shift.names.map((name, i) => <li key={i} className="break-words"><RosterName name={name} spoken={spokenName(name)} /></li>)}
              </ul>
            )}
            {others && <p className={`${shift.names.length > 0 ? "mt-0.5" : "mt-1"} text-sm text-gray-700 break-words`}>{others}</p>}
            {!others && shift.names.length === 0 && <p className="mt-1 text-sm text-gray-700">{t("nobody")}</p>}
          </div>
        )
      })}

      {eventPageUrl && (
        <p className="text-sm">
          <a href={rosterEventHref(eventPageUrl)} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{t("seeOthers")}</a>
        </p>
      )}

      <div className="border-t border-gray-100 pt-3 space-y-2">
        {data.state === "minor" ? (
          <p className="text-sm text-gray-700">{tFields("visibility.minor", { word })}</p>
        ) : (
          <form ref={group} onSubmit={save} noValidate className="space-y-2">
            {data.state === "pending" && <p className="text-sm text-gray-900">{t("pending")}</p>}
            <RosterVisibilityChoice
              id={CHOICE_ID}
              value={choice}
              onChange={(v) => { if (busy) return; setPicked(v); setStatus(""); setFailure("") }}
              displayName={data.displayName}
              docHref={ROSTER_DOC_LINKS.personal}
              error={missing ? failure : null}
            />
            {data.state === "visible_confirmed" && (
              <p className="flex flex-wrap items-center gap-x-3 text-sm text-gray-700">
                <span id={WIDEN_ID}>{t("widen")}</span>
                <button
                  type="button"
                  onClick={() => change("widen")}
                  aria-describedby={WIDEN_ID}
                  aria-disabled={busy || undefined}
                  className="min-h-11 rounded-xl px-2 -mx-2 text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 aria-disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  {t("widenAction")}
                </button>
              </p>
            )}
            <button
              type="submit"
              aria-disabled={busy || undefined}
              className="min-h-11 rounded-xl border border-blue-600 bg-white px-4 text-sm font-medium text-blue-700 hover:bg-blue-50 aria-disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {busy ? t("saving") : t("save")}
            </button>
          </form>
        )}
        {/* Always mounted, so that the next text is voiced (announce). A missing choice is said on
            the field, which takes the focus. */}
        <p role="alert" lang={failure && !missing && frenchFailure ? ownLang : undefined} className={failure && !missing ? "text-sm text-red-700" : "sr-only"}>{missing ? "" : failure}</p>
        <p role="status" className={status ? "text-sm text-green-800" : "sr-only"}>{status}</p>
      </div>
    </section>
  )
}
