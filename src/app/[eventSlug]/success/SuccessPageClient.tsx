"use client"

import { useParams, useSearchParams } from "next/navigation"
import { WAITLIST_STEPS } from "@/lib/waitlist-copy"
import { readOutcome, requestNotice, waitlistNotice, UNPROVEN_RETRY_TEXT, UNPROVEN_TEXT } from "@/lib/signup-outcome"
import { confirmationDeadlineLabel, confirmationRequestNotice } from "@/lib/signup-confirmation"
import Link from "next/link"
import { Suspense, useEffect, useRef, useState } from "react"
import OrgPageFooter from "@/components/OrgPageFooter"
import PushSubscribeButton from "@/components/PushSubscribeButton"
import EmbedFrame from "@/components/public/EmbedFrame"
import { readUpdatedParams, updatedNotice } from "@/lib/signup-updates"
import { EMBED_PARAM, NEW_TAB_HINT, isEmbedMode, markReturnToSchedule } from "@/lib/embed"
import { PERSONAL_LINK_DOC_LINKS, PERSONAL_LINK_EMAIL_NOTE } from "@/lib/personal-link"
import { showsPersonalLinkEmailNote, successBackLink, successHeading } from "@/lib/registration-success"
import DocMoreLink from "@/components/DocMoreLink"
import { tokenOrNull, tokenPath } from "@/lib/token-path"
import { readSignupSeriesOutcome, signupSeriesNotice } from "@/lib/registration-series-copy"
import { ABSENCE_DOC_LINK, SIGNUP_ABSENCE_PREFIX } from "@/lib/volunteer-absence-copy"

type RegistrationData = {
  volunteer: { firstName: string; email: string }
  registrations: { shift: { label: string; date?: string; startTime?: string } }[]
  /** Sanitised by the server (#1864). */
  confirmationHtml: string | null
  /** Dates of theirs during an absence they declared (#1923); only behind their link. */
  absenceNotice?: string[] | null
}

function SuccessContent() {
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
  const notice = requestNotice(outcome)
  // Places on some shifts, the waiting list on others: said under the heading, as a request is.
  const waitNotice = waitlistNotice(outcome)
  // A request waiting for the address's confirmation (#1253): no place is firm yet, and the page
  // says which email to open and until when the places are held.
  const confirmationNotice = outcome.emailConfirmation
    ? confirmationRequestNotice({
        held: outcome.held,
        waiting: outcome.waiting,
        deadline: confirmationDeadlineLabel(outcome.expiresAt, outcome.timeZone ?? "Europe/Zurich"),
      })
    : null
  // What a sign-up from the personal page updated (#1013), from the address: there at first render.
  const updatedLine = updatedNotice(readUpdatedParams(params))
  // « Venir chaque mardi » (#1921): one more static line, read with the outcome it belongs to.
  const seriesLine = signupSeriesNotice(readSignupSeriesOutcome(params.get("series")))
  // No dead end (#1097): back to the event, and where the personal link is when the page has
  // none to show (a public sign-up: the link only goes out by email, #285).
  const back = successBackLink(eventSlug, params, embed)
  const emailNote = !outcome.emailConfirmation && showsPersonalLinkEmailNote({ hasToken: !!token, embed, waitlistOnly: isWaitlist })

  // The same string as the tab title (#1707, page.tsx). Focus goes to it on arrival: the page is
  // reached without a full load, and a screen reader then says the outcome instead of nothing;
  // embedded, that also brings the confirmation into view in the site around the frame.
  const heading = successHeading(params)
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
        <p className="text-gray-700 text-sm mb-3">{confirmationNotice.text}</p>
        {confirmationNotice.deadline && (
          <p className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 text-left mb-3">{confirmationNotice.deadline}</p>
        )}
        {confirmationNotice.waitlist && <p className="text-gray-700 text-sm mb-6">{confirmationNotice.waitlist}</p>}
        {seriesLine && <p className="text-gray-700 text-sm mb-6">{seriesLine}</p>}
      </>
    ) : (
      <>
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-gray-900 mb-2 focus:outline-none">{heading}</h1>
        <p className="text-gray-700 text-sm mb-3">{UNPROVEN_TEXT}</p>
        {seriesLine && <p className="text-gray-700 text-sm mb-3">{seriesLine}</p>}
        <p className="text-gray-700 text-sm mb-6">
          {UNPROVEN_RETRY_TEXT}{" "}
          <DocMoreLink href={PERSONAL_LINK_DOC_LINKS.personalLink} about="ton lien personnel" />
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
          {regData?.absenceNotice && regData.absenceNotice.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 text-left mb-4 space-y-2">
              {regData.absenceNotice.map((text, i) => (
                <p key={i}>{i === 0 && <strong>{SIGNUP_ABSENCE_PREFIX}</strong>}{text}</p>
              ))}
              <p><DocMoreLink href={ABSENCE_DOC_LINK} about="les absences" /></p>
            </div>
          )}

          {isWaitlist ? (
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 text-sm text-amber-900 text-left mb-6">
              <h2 className="font-medium mb-2">Comment ça marche</h2>
              <ol className="list-decimal pl-5 space-y-1">
                {WAITLIST_STEPS.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </div>
          ) : fetching ? (
            <div className="flex justify-center py-4">
              <span className="sr-only">Chargement des détails</span>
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
              className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-sm text-blue-900 text-left mb-6"
              dangerouslySetInnerHTML={{ __html: confirmationHtml }}
            />
          ) : (
            <p className="text-gray-500 text-sm mb-6">
              Merci pour ton engagement. Un email de confirmation a été envoyé.
            </p>
          )}

          {emailNote && (
            <p className="text-gray-700 text-sm mb-6">
              {PERSONAL_LINK_EMAIL_NOTE}{" "}
              <DocMoreLink href={PERSONAL_LINK_DOC_LINKS.personalLink} about="ton lien personnel" />
            </p>
          )}

          {token && (
            <div className="bg-gray-50 rounded-xl p-4 mb-6 space-y-3">
              <div>
                <p className="text-xs text-gray-500 mb-2">Lien pour modifier ou annuler</p>
                {embed ? (
                  <a
                    href={`/my/${encodeURIComponent(token)}`}
                    target="_blank"
                    rel="noopener"
                    className="text-blue-600 text-sm font-medium underline break-all"
                  >
                    Accéder à mon inscription{" "}<span className="sr-only">{NEW_TAB_HINT}</span>
                  </a>
                ) : (
                  <Link
                    href={`/my/${encodeURIComponent(token)}`}
                    className="text-blue-600 text-sm font-medium underline break-all"
                  >
                    Accéder à mon inscription
                  </Link>
                )}
              </div>
              {regData && !isWaitlist && !onlyRequests && !embed && (
                <PushSubscribeButton editToken={token} />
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
            {back.label}
          </Link>
        </div>
      </div>
    </main>
    {/* After </main>: a footer inside main loses its contentinfo role. */}
    <div className="px-4"><OrgPageFooter variant={embed ? "embed" : "event"} /></div>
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
