"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { useEffect, useLayoutEffect, useState } from "react"
import DocMoreLink from "@/components/DocMoreLink"
import LinkRequestForm from "@/components/LinkRequestForm"
import SeriesStop, { seriesStopKeepId, seriesStopTriggerId, type StopResult } from "@/components/public/SeriesStop"
import { frenchLang } from "@/i18n/locales"
import { replyText } from "@/i18n/reply"
import { announce } from "@/lib/announce"
import { titleWithSiteName } from "@/lib/document-title"
import { focusFirstAvailable, isFocusDropped, type FocusCandidate } from "@/lib/focus-return"
import { fmtRange } from "@/lib/gantt-utils"
import { SECTION_DOC_LINKS, docHref } from "@/lib/help-links"
import { seriesUntil, type StoppableSeries } from "@/lib/registration-series-copy"
import { useRhythm } from "@/components/public/useRhythm"
import { seriesHoursText, seriesStoppedText, seriesTitleText } from "@/lib/series-texts"

/**
 * « Ce lien ne fonctionne pas » on the personal page: why, and how to get a new link. The link of a
 * cancelled registration also shows the regular activities it may still stop (#1921), and nothing
 * else of the person: `stoppable`, empty for every other link. `refusal` is what
 * the route answered; null for the page's own reason, about the link or, with `loadFailed`, about the connection.
 */

const TITLE_ID = "link-not-working-title"
const activityId = (id: string) => `stoppable-${id}`
const activityTitleId = (id: string) => `stoppable-title-${id}`
const byId = (id: string) => () => document.getElementById(id)

export default function LinkNotWorking({ token, refusal, loadFailed = false, stoppable }: { token: string; refusal: { reply?: unknown; error?: unknown } | null; loadFailed?: boolean; stoppable: StoppableSeries[] }) {
  const t = useTranslations("series")
  const rhythm = useRhythm()
  const tLink = useTranslations("linkRequest.notWorking")
  const locale = useLocale()
  const reason = replyText(refusal, useTranslations("replies"))
  // The tab opened as « Mes inscriptions » (the route's layout).
  useEffect(() => { document.title = titleWithSiteName(tLink("title")) }, [tLink])
  const [activities, setActivities] = useState(stoppable)
  const [openFor, setOpenFor] = useState<string | null>(null)
  const [stopped, setStopped] = useState("")
  const [status, setStatus] = useState("")

  // As on « Mes inscriptions »: focus moves once React has committed the render it goes with, and
  // only if it is still where the action came from (an address being typed keeps it).
  const [focusRequest, setFocusRequest] = useState<{ candidates: FocusCandidate[]; regionId: string; after?: () => void } | null>(null)
  useLayoutEffect(() => {
    if (!focusRequest) return
    const active = document.activeElement
    if (isFocusDropped(active) || document.getElementById(focusRequest.regionId)?.contains(active)) focusFirstAvailable(focusRequest.candidates)
    focusRequest.after?.()
  }, [focusRequest])

  function open(id: string) {
    setOpenFor(id)
    setFocusRequest({ candidates: [byId(seriesStopKeepId(id)), byId(seriesStopTriggerId(id))], regionId: activityId(id) })
  }
  function keep(id: string) {
    setOpenFor(null)
    setFocusRequest({ candidates: [byId(seriesStopTriggerId(id))], regionId: activityId(id) })
  }
  function done(id: string, result: StopResult) {
    const text = seriesStoppedText(result, t)
    // From the list as it is when the answer lands: another stop may have ended meanwhile.
    setActivities((current) => current.filter((s) => s.id !== id))
    setOpenFor((current) => (current === id ? null : current))
    setStopped(text)
    // The next activity rather than the title while one is left: « Ce lien ne fonctionne pas »
    // read right after a stop would sound like a failure.
    setFocusRequest({
      candidates: [...stoppable.filter((s) => s.id !== id).map((s) => byId(activityTitleId(s.id))), byId(TITLE_ID)],
      regionId: activityId(id),
      after: () => announce(setStatus, text),
    })
  }

  return (
    <>
      <p role="status" className="sr-only">{status}</p>
      <main className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-10 wrap-anywhere">
        <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-8 text-center">
          <h1 id={TITLE_ID} tabIndex={-1} className="text-lg font-semibold text-gray-900 mb-2 focus:outline-none">{tLink("title")}</h1>
          <p lang={reason?.french ? frenchLang(locale) : undefined} className="text-sm text-gray-700 mb-4">{reason?.text ?? tLink(loadFailed ? "loadFailed" : "invalid")}</p>
          <LinkRequestForm />
          <p className="mt-4 text-sm"><DocMoreLink href={docHref(SECTION_DOC_LINKS.benevole.brokenLink)}>{tLink.rich("guide", { hidden: (chunks) => <span className="sr-only">{chunks}</span> })}</DocMoreLink></p>
          {activities.map((s) => (
            <article key={s.id} id={activityId(s.id)} aria-labelledby={activityTitleId(s.id)} className="mt-6 border-t border-gray-200 pt-4 space-y-3 text-left">
              <div>
                <h2 id={activityTitleId(s.id)} tabIndex={-1} className="font-medium text-gray-900 text-sm focus:outline-none">{seriesTitleText(s.pattern, s.roleName, t, rhythm)}<span className="sr-only">, {seriesHoursText(s, t)}</span></h2>
                <p className="text-xs text-gray-700 mt-0.5">{t("until", { hours: fmtRange(s.startTime, s.endTime), day: seriesUntil(s.untilDay) })}</p>
              </div>
              <SeriesStop
                cancelledLink token={token} series={s} text={t("stopping.none")}
                open={openFor === s.id} onOpen={() => open(s.id)} onKeep={() => keep(s.id)} onStopped={(result) => done(s.id, result)}
              />
            </article>
          ))}
          {/* Voiced by the status region above; shown here for everyone else. */}
          {stopped && <p className="mt-6 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-left text-sm text-gray-900">{stopped}</p>}
          <Link href="/" className="inline-block mt-6 text-blue-700 text-sm underline underline-offset-2">{tLink("home")}</Link>
        </div>
      </main>
    </>
  )
}
