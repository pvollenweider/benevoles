"use client"

import { useParams, useSearchParams } from "next/navigation"
import { useFormatter, useLocale, useMessages, useTranslations } from "next-intl"
import { instantParts } from "@/i18n/format"
import { frenchLang } from "@/i18n/locales"
import { WAITLIST_OFFER_HOURS } from "@/lib/waitlist-copy"
import { readOutcome, requestNotice, showsWaitlistNotice } from "@/lib/signup-outcome"
import { confirmationRequestNotice } from "@/lib/signup-confirmation"
import Link from "next/link"
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react"
import OrgPageFooter from "@/components/OrgPageFooter"
import PushSubscribeButton from "@/components/PushSubscribeButton"
import EmbedFrame from "@/components/public/EmbedFrame"
import { readUpdatedParams } from "@/lib/signup-updates"
import { EMBED_PARAM, isEmbedMode, markReturnToSchedule } from "@/lib/embed"
import { PERSONAL_LINK_DOC_LINKS } from "@/lib/personal-link"
import { showsPersonalLinkEmailNote, successBackLink, successHeading } from "@/lib/registration-success"
import DocMoreLink from "@/components/DocMoreLink"
import { tokenOrNull, tokenPath } from "@/lib/token-path"
import { readSignupSeriesOutcome } from "@/lib/registration-series-copy"
import { teamNameOf } from "@/lib/team-name"
import { signupAbsenceTexts } from "@/lib/signup-absence-texts"
import { ABSENCE_DOC_LINK, type SignupAbsence } from "@/lib/volunteer-absence-copy"

type RegistrationData = {
  volunteer: { firstName: string; email: string }
  registrations: { shift: { label: string; date?: string; startTime?: string } }[]
  /** Sanitised by the server (#1864). */
  confirmationHtml: string | null
  /** Dates of theirs during an absence they declared (#1923); only behind their link. */
  absence?: SignupAbsence | null
}

const WAITLIST_STEPS = ["notConfirmed", "order", "offer", "accept", "noAnswer"] as const

const hidden = (text: ReactNode) => <span className="sr-only">{text}</span>

function SuccessContent() {
  const t = useTranslations("signupSuccess")
  const tStep = useTranslations("waitlistSteps")
  const { footer, push } = useMessages()
  const format = useFormatter()
  // What the server or the association wrote, in French.
  const locale = useLocale()
  const french = frenchLang(locale)
  const tAbsence = useTranslations("signupAbsence")
  const team = useTranslations("common")("team")
  const params = useSearchParams()
  const { eventSlug } = useParams<{ eventSlug: string }>()
  // Only a value shaped like a token is used: anything else is as if the address had none.
  const token = tokenOrNull(params.get("token"))
  // The embedded sign-up (#948): same confirmation inside the association's site, without the site
  // footer; the personal page opens in a new tab, and push reminders are offered there instead
  // (a third-party frame may not ask for notifications).
  const embed = isEmbedMode(params.get(EMBED_PARAM))
  const headingRef = useRef<HTMLHeadingElement>(null)
  const outcome = readOutcome(params)
  const isWaitlist = outcome.waitlist
  // Only requests, no place yet (#484): no celebration, no confirmation message.
  const onlyRequests = outcome.requested > 0 && outcome.active === 0
  const request = requestNotice(outcome)
  const notice = request && t(`request.${request}`, { count: outcome.requested })
  // Places on some shifts, the waiting list on others: said under the heading, as a request is.
  const waitNotice = showsWaitlistNotice(outcome) ? t("waitlisted", { count: outcome.waitlisted, hours: WAITLIST_OFFER_HOURS }) : null
  // A request waiting for the address's confirmation (#1253): no place is firm yet, and the page
  // says which email to open and until when the places are held.
  const confirmationNotice = outcome.emailConfirmation
    ? confirmationRequestNotice(outcome)
    : null
  const expiresAt = outcome.expiresAt ? new Date(outcome.expiresAt) : null
  const deadline = confirmationNotice?.deadline && expiresAt && !Number.isNaN(expiresAt.getTime())
    ? t("confirmByEmail.deadline", instantParts(expiresAt, outcome.timeZone ?? "Europe/Zurich"))
    : null
  // What a sign-up from the personal page updated (#1013), from the address: there at first render.
  const updates = readUpdatedParams(params)
  const updated = [...updates.contact.map((field) => t(`updated.${field}`)), ...(updates.answers > 0 ? [t("updated.answers", { count: updates.answers })] : [])]
  const updatedLine = updated.length > 0 ? t("updated.line", { list: format.list(updated) }) : null
  // « Venir chaque mardi » (#1921): one more static line, read with the outcome it belongs to.
  const series = readSignupSeriesOutcome(params.get("series"))
  const seriesLine = series === null ? null : typeof series === "number" ? t("series.inPlace", { count: series }) : t(`series.${series}`)
  // No dead end (#1097): back to the event, and where the personal link is when the page has
  // none to show (a public sign-up: the link only goes out by email, #285).
  const back = successBackLink(eventSlug, params, embed)
  const emailNote = !outcome.emailConfirmation && showsPersonalLinkEmailNote({ hasToken: !!token, embed, waitlistOnly: isWaitlist })

  // The same text as the tab title (#1707, page.tsx). Focus goes to it on arrival: the page is
  // reached without a full load, and a screen reader then says the outcome instead of nothing;
  // embedded, that also brings the confirmation into view in the site around the frame.
  const { key, count } = successHeading(params)
  const heading = t(`heading.${key}`, { count })
  useEffect(() => {
    headingRef.current?.focus()
  }, [heading])

  const [regData, setRegData] = useState<RegistrationData | null>(null)
  const [fetching, setFetching] = useState(!!token)

  useEffect(() => {
    const url = tokenPath("/api/public/registrations", token)
    if (!url) return
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && !d.error) setRegData(d)
      })
      .catch(() => {})
      .finally(() => setFetching(false))
  }, [token])

  const confirmationHtml = regData?.confirmationHtml ?? null

  // Without a link of its own (a public sign-up without proof of the address, AUTHZ-01): one
  // neutral page, whatever happened; the emails say what was recorded.
  const card = !token ? (
    confirmationNotice ? (
      <>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">{heading}</h1>
        <p className="text-gray-700 text-sm mb-3">{t("confirmByEmail.text")}</p>
        {deadline && (
          <p className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 text-left mb-3">{deadline}</p>
        )}
        {confirmationNotice.waitlist && <p className="text-gray-700 text-sm mb-6">{t(`confirmByEmail.${confirmationNotice.waitlist}`)}</p>}
        {seriesLine && <p className="text-gray-700 text-sm mb-6">{seriesLine}</p>}
      </>
    ) : (
      <>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">{heading}</h1>
        <p className="text-gray-700 text-sm mb-3">{t("received.text")}</p>
        {seriesLine && <p className="text-gray-700 text-sm mb-3">{seriesLine}</p>}
        <p className="text-gray-700 text-sm mb-6">
          {t("received.retry")}{" "}
          <DocMoreLink href={PERSONAL_LINK_DOC_LINKS.personalLink}>{t.rich("personalLink.guide", { hidden })}</DocMoreLink>
        </p>
      </>
    )
  ) : null

  const content = (
    <>
    <main className={`${embed ? "" : "flex-1"} bg-gray-50 flex flex-col px-4`}>
      <div className={`flex-1 flex items-center justify-center ${embed ? "py-6" : "py-12"}`}>
        <div
          role="status"
          aria-live="polite"
          // Only what is added is read (the absence reminder arrives after the details load): the
          // heading has focus and is said already.
          aria-atomic="false"
          className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-8 text-center"
        >
          {card ?? (
            <>
          <span aria-hidden="true" className="text-5xl block mb-4">{outcome.emailConfirmation ? "✉️" : isWaitlist || onlyRequests ? "🕐" : "🎉"}</span>
          <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">{heading}</h1>
          {notice && (
            <p className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 text-left mb-4">{notice}</p>
          )}
          {waitNotice && (
            <p className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 text-left mb-4">{waitNotice}</p>
          )}
          {updatedLine && <p className="text-sm text-gray-700 mb-4">{updatedLine}</p>}
          {seriesLine && <p className="text-sm text-gray-700 mb-4">{seriesLine}</p>}
          {/* « Attention » before it: the reminder does not rest on the colour of its box (WCAG 1.4.1). */}
          {regData?.absence && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 text-left mb-4 space-y-2">
              {signupAbsenceTexts(regData.absence, (key, values) => tAbsence(key, values as never), locale, teamNameOf(regData.absence.organizationName, team)).map((text, i) => (
                <p key={i}>{i === 0 && <strong>{t("absence.prefix")}</strong>}{text}</p>
              ))}
              <p><DocMoreLink href={ABSENCE_DOC_LINK}>{t.rich("absence.guide", { hidden })}</DocMoreLink></p>
            </div>
          )}

          {isWaitlist ? (
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 text-sm text-amber-900 text-left mb-6">
              <h2 className="font-medium mb-2">{t("howItWorks")}</h2>
              <ol className="list-decimal pl-5 space-y-1">
                {WAITLIST_STEPS.map((step) => <li key={step}>{tStep(step, { hours: WAITLIST_OFFER_HOURS })}</li>)}
              </ol>
            </div>
          ) : fetching ? (
            <div className="flex justify-center py-4">
              <span className="sr-only">{t("loading")}</span>
              <svg
                aria-hidden="true"
                className="h-5 w-5 text-blue-400 motion-safe:animate-spin"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          ) : onlyRequests ? null : confirmationHtml ? (
            <div
              lang={french}
              className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-sm text-blue-900 text-left mb-6"
              dangerouslySetInnerHTML={{ __html: confirmationHtml }}
            />
          ) : (
            <p className="text-gray-500 text-sm mb-6">
              {t("thanks")}
            </p>
          )}

          {emailNote && (
            <p className="text-gray-700 text-sm mb-6">
              {t("personalLink.inEmail")}{" "}
              <DocMoreLink href={PERSONAL_LINK_DOC_LINKS.personalLink}>{t.rich("personalLink.guide", { hidden })}</DocMoreLink>
            </p>
          )}

          {token && (
            <div className="bg-gray-50 rounded-xl p-4 mb-6 space-y-3">
              <div>
                <p className="text-xs text-gray-500 mb-2">{t("personalLink.title")}</p>
                {embed ? (
                  <a
                    href={`/my/${encodeURIComponent(token)}`}
                    target="_blank"
                    rel="noopener"
                    className="text-blue-600 text-sm font-medium underline break-all"
                  >
                    {t.rich("personalLink.openNewTab", { hidden })}
                  </a>
                ) : (
                  <Link
                    href={`/my/${encodeURIComponent(token)}`}
                    className="text-blue-600 text-sm font-medium underline break-all"
                  >
                    {t("personalLink.open")}
                  </Link>
                )}
              </div>
              {regData && !isWaitlist && !onlyRequests && !embed && (
                <PushSubscribeButton editToken={token} texts={push} />
              )}
            </div>
          )}

            </>
          )}

          {/* Back to the event (#1097); embedded, to its schedule in the frame. Not prefetched in
              view: the prefetch request drops the query, so without an organisation subdomain
              (`?org=`, local runs and Lighthouse) it answered 404 in the console. */}
          <Link
            href={back.href}
            prefetch={false}
            onClick={embed ? markReturnToSchedule : undefined}
            className="block w-full bg-gray-900 text-white rounded-xl py-3 text-sm font-medium hover:bg-gray-800 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {t(`back.${back.label}`)}
          </Link>
        </div>
      </div>
    </main>
    {/* After </main>: a footer inside main loses its contentinfo role. */}
    <div className="px-4"><OrgPageFooter variant={embed ? "embed" : "event"} texts={footer} /></div>
    </>
  )
  return embed ? <EmbedFrame>{content}</EmbedFrame> : content
}

export default function SuccessPageClient() {
  return (
    <Suspense>
      <SuccessContent />
    </Suspense>
  )
}
