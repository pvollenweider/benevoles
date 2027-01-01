// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useLocale, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { useTeamName } from "@/components/public/TeamNameContext"
import ShiftInfoList from "@/components/ShiftInfoList"
import { WAITLIST_OFFER_HOURS } from "@/lib/waitlist-copy"
import { answerNote } from "@/lib/public-timeline"
import { allowedOverlapText, gapText, sharedDataText, totalText } from "@/lib/signup-form-texts"
import { allowedOverlapNotices, gapAfter, hasOverlap, recapShifts, type RecapHeldShift, type RecapShiftInput } from "@/lib/signup-recap"
import type { ShiftInfo } from "@/lib/shift-info"
import type { WorkloadShift } from "@/lib/workload"
import { workloadFactText } from "@/lib/workload-texts"
import { blocksWorkload, recapWorkloadNotices, workloadNeedsBirthDate, type WorkloadMode } from "@/lib/workload-view"

type Props = {
  /** The shifts being added; never those already held (#1596). */
  shifts: (RecapShiftInput & ShiftInfo)[]
  requirePhone: boolean
  phoneGiven: boolean
  commentGiven: boolean
  /** Labels of the custom questions answered (#483), listed in « Partagé avec … ». */
  answeredQuestions?: string[]
  /** Shifts this volunteer already holds on the event, never listed (#1596), counted in the workload warnings (#465) and the overlap warning (#1467). */
  heldShifts?: (WorkloadShift & Partial<RecapHeldShift>)[]
  timeZone: string
  /** How the event judges workload (#465 warnings, or its #1171 protection); warnings by default. */
  workload?: WorkloadMode
  /** The birth date typed in the form (#1171, lot 2): the minors' limits apply to the recap too. */
  birthDate?: string
  /** Compact for the sidebar, roomier inside the form card. */
  variant: "card" | "sidebar"
  /** The event allows overlapping shifts (#1467): warn, never refuse. */
  eventOverlapsAllowed?: boolean
}

/**
 * The recap before « Confirmer mon inscription » (#373): shifts in order with day and hours,
 * what sits between them, waitlist and age flags, and the personal data that will be sent.
 * Pure render; the same component sits in the form card (phone) and the sidebar (desktop).
 */
export default function SignupRecap({ shifts, requirePhone, phoneGiven, commentGiven, answeredQuestions = [], heldShifts = [], timeZone, workload: mode = { kind: "warnings", timeZone }, birthDate, variant, eventOverlapsAllowed = false }: Props) {
  const ownLang = frenchLang(useLocale())
  const t = useTranslations("signupForm")
  const tSchedule = useTranslations("eventSchedule")
  const tWorkload = useTranslations("workload")
  const team = useTeamName()
  const rows = recapShifts(shifts)
  const heading = t(heldShifts.length > 0 ? "recap.added" : "recap.yours")
  // Waitlist entries may never become shifts: only firm places count (#465).
  const workload = recapWorkloadNotices(shifts.filter((sh) => !rows.find((r) => r.id === sh.id)?.waitlist), heldShifts, mode, birthDate ? { birthDate } : null)
  const blocks = blocksWorkload(mode)
  const byId = new Map(shifts.map((s) => [s.id, s]))
  const needsBirthDate = rows.some((r) => r.minAge !== null) || workloadNeedsBirthDate(mode)
  const overlap = hasOverlap(rows, eventOverlapsAllowed)
  // The event allows overlaps (#1467): one amber block at the top, never the red refusal. The
  // per-pair line still says it, in the same plain words. The block's id is given to the card only
  // (the recap is rendered twice): the confirm button references that single element.
  const allowedNotices = eventOverlapsAllowed ? allowedOverlapNotices(rows, heldShifts) : []
  const dense = variant === "sidebar"
  const allowedBlockId = !dense && allowedNotices.length > 0 ? "signup-recap-allowed-overlaps" : undefined
  const text = dense ? "text-xs" : "text-sm"
  const toCheck = (words: React.ReactNode) => <strong className="font-semibold text-amber-900">{words}</strong>

  return (
    <div className={dense ? "" : "space-y-3"}>
      {/* h2 in the sidebar (under the page h1), h3 in the card (under « Tes informations »). */}
      {dense ? (
        <h2 className="px-4 pt-3 pb-1 text-xs font-semibold text-gray-600">{heading} <span className="font-normal">· {totalText(rows, t)}</span></h2>
      ) : (
        <h3 className="text-xs font-semibold text-gray-600">{heading} <span className="font-normal">· {totalText(rows, t)}</span></h3>
      )}
      {overlap && (
        <p className={`${dense ? "mx-4 mb-2" : ""} rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800`}>
          {t.rich("recap.overlap", { strong: (text) => <strong>{text}</strong> })}
        </p>
      )}
      {allowedNotices.length > 0 && (
        <div id={allowedBlockId} className={`${dense ? "mx-4 mb-2" : ""} rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-950`}>
          <p>
            {allowedNotices.length === 1 ? t.rich("recap.check", { fact: allowedOverlapText(allowedNotices[0], t), strong: toCheck }) : t.rich("recap.checkSeveral", { strong: toCheck })}
          </p>
          {allowedNotices.length > 1 && (
            <ul role="list" className="mt-1 space-y-0.5">
              {allowedNotices.map((n, i) => <li key={i}>{allowedOverlapText(n, t)}</li>)}
            </ul>
          )}
          <p className="mt-1 wrap-anywhere">{t("recap.advice", { team })}</p>
        </div>
      )}
      {workload.length > 0 && (blocks ? (
        // A protected event (#1171): the server refuses this sign-up, said before confirming.
        <div className={`${dense ? "mx-4 mb-2" : ""} rounded-lg bg-red-50 border border-red-300 px-3 py-2 text-xs text-red-800`}>
          <p className="font-semibold">{t("recap.tooMuch.title")}</p>
          <ul role="list" className="mt-1 space-y-0.5">
            {workload.map((w) => <li key={w.key}>{workloadFactText(w.fact, tWorkload)}</li>)}
          </ul>
          <p className="mt-1">{t("recap.tooMuch.advice")}</p>
        </div>
      ) : (
        <div className={`${dense ? "mx-4 mb-2" : ""} rounded-lg bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-950`}>
          <p className="font-semibold">{t("recap.busyDay.title")}</p>
          <ul role="list" className="mt-1 space-y-0.5">
            {workload.map((w) => <li key={w.key}>{workloadFactText(w.fact, tWorkload)}</li>)}
          </ul>
          <p className="mt-1">{t("recap.busyDay.advice")}</p>
        </div>
      ))}
      {/* role="list": Safari/VoiceOver drops list semantics once Tailwind removes the markers. */}
      <ol role="list" className={dense ? "divide-y divide-gray-100" : "space-y-2"}>
        {rows.map((r, i) => {
          const gap = gapAfter(rows, i, eventOverlapsAllowed)
          const label = gap ? gapText(gap, t) : null
          const source = byId.get(r.id)
          const answer = source ? answerNote(source, tSchedule) : null
          return (
            <li key={r.id} className={dense ? "px-4 py-3" : "rounded-lg bg-white border border-gray-200 px-3 py-2"}>
              <p className={`${text} font-medium text-gray-900`} lang={ownLang}>{r.name}</p>
              <p className="text-xs text-gray-700 mt-0.5">
                {r.dayLabel} · <span className="font-mono">{r.timeLabel}</span>
              </p>
              <p className="flex flex-wrap gap-1.5 mt-1">
                <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${r.waitlist || r.request ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-900"}`}>
                  {t(r.waitlist ? "recap.state.waitlist" : r.request ? "recap.state.request" : "recap.state.free")}
                </span>
                {r.minAge !== null && (
                  <span className="inline-block rounded-full px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-800">{t("recap.minAge", { age: r.minAge })}</span>
                )}
                {answer && (
                  <span className="inline-block rounded-full px-2 py-0.5 text-xs font-medium bg-gray-100 text-gray-800">{answer}</span>
                )}
              </p>
              {source && <ShiftInfoList info={source} className="mt-1 text-xs text-gray-600" />}
              {label && (
                <p className={`mt-1.5 text-xs ${gap?.kind === "overlap" ? "font-medium text-red-800" : "text-gray-600"}`}>
                  <span aria-hidden="true">↓ </span>{label}
                </p>
              )}
            </li>
          )
        })}
      </ol>
      {rows.some((r) => r.waitlist) && <p className={`${dense ? "px-4 pb-2" : ""} text-xs text-amber-900`}>{t("recap.waitlist", { hours: WAITLIST_OFFER_HOURS })}</p>}
      {rows.some((r) => r.request) && <p className={`${dense ? "px-4 pb-2" : ""} text-xs text-amber-900`}>{t("recap.request")}</p>}
      <div className={`${dense ? "px-4 py-3 border-t border-gray-100" : "rounded-lg bg-white border border-gray-200 px-3 py-2"}`}>
        <p className="text-xs font-semibold text-gray-600 wrap-anywhere">{t("recap.shared.with", { team })}</p>
        <p className="text-xs text-gray-700 mt-0.5">
          {sharedDataText({ requirePhone, phoneGiven, needsBirthDate, commentGiven, answeredQuestions }, t)}
        </p>
      </div>
    </div>
  )
}
