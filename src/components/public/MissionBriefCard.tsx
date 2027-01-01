// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useLocale, useMessages, useTranslations } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { useTeamName } from "@/components/public/TeamNameContext"
import { fmtRange } from "@/lib/gantt-utils"
import { MISSION_BRIEF_ID, missionBrief, orgContactHref, type BriefEvent, type BriefShift } from "@/lib/mission-brief"
import ReadBeforeLinks from "@/components/ReadBeforeLinks"
import PhoneLink from "@/components/PhoneLink"
import MapLink from "@/components/MapLink"
import EmergencyNote from "@/components/EmergencyNote"

const linkCls = "text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * « Avant ta mission » (#560), at the top of the personal page: the next confirmed shift, when
 * and where, whom to contact on site, the instruction, then the event's information pages and
 * the organization's email. Each line only when there is something to say.
 */
export default function MissionBriefCard({ shift, event, eventTitle, contactEmail }: {
  shift: BriefShift
  event: BriefEvent
  eventTitle: string
  contactEmail: string | null
}) {
  const team = useTeamName()
  const t = useTranslations("missionBrief")
  const texts = useMessages().shiftInfo
  /** On what the association wrote: the shift, the place, the instructions, the pages. */
  const ownLang = frenchLang(useLocale())
  const brief = missionBrief(shift, event, texts)
  // Shift dates are calendar days at midnight UTC: read them in UTC, whatever the visitor's zone.
  const date = dateText(new Date(shift.date), currentLocale(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
  return (
    <section id={MISSION_BRIEF_ID} aria-labelledby="mission-brief-title" className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div>
        <h2 id="mission-brief-title" className="text-base font-semibold text-gray-900">{t("title")}</h2>
        <p lang={ownLang} className="text-sm font-medium text-gray-900 mt-0.5 break-words">{shift.label}</p>
      </div>
      <dl className="space-y-2 text-sm text-gray-800">
        <div>
          <dt className="font-medium text-gray-900">{t("when")}</dt>
          <dd>{date}, {fmtRange(shift.startTime, shift.endTime)}</dd>
        </div>
        {brief.place && (
          <div>
            <dt className="font-medium text-gray-900">{texts.place}</dt>
            <dd className="break-words">
              {ownLang && brief.place.own ? <span lang={ownLang}>{brief.place.text}</span> : brief.place.text}
              {brief.place.href && (
                <>
                  {" "}
                  <MapLink href={brief.place.href} place={brief.place.text} className="text-blue-700 hover:text-blue-900" />
                </>
              )}
            </dd>
          </div>
        )}
        {brief.contact && (
          <div>
            <dt className="font-medium text-gray-900">{brief.contact.kind === "day" ? texts.dayContact : texts.contact}</dt>
            <dd className="break-words">
              {brief.contact.name}
              {brief.contact.name && brief.contact.phone && ", "}
              {brief.contact.phone && <PhoneLink name={brief.contact.name} phone={brief.contact.phone} />}
              {brief.contact.kind === "day" && <EmergencyNote className="mt-1" />}
            </dd>
          </div>
        )}
        {brief.leaders.length > 0 && (
          <div>
            <dt className="font-medium text-gray-900">{brief.leaders.length > 1 ? texts.leaders : texts.leader}</dt>
            <dd className="break-words">{brief.leaders.join(", ")}</dd>
          </div>
        )}
        {brief.instructions && (
          <div>
            <dt className="font-medium text-gray-900">{texts.instructions}</dt>
            <dd lang={ownLang} className="whitespace-pre-line break-words">{brief.instructions}</dd>
          </div>
        )}
      </dl>
      {/* The pages attached to the next shift's poste (#1324): after the <dl>, not inside it. */}
      <ReadBeforeLinks pages={brief.readBefore} label={texts.readBefore} />
      {brief.pages.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-gray-900">{t("pages")}</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {brief.pages.map((p) => (
              <li key={p.url}><a href={p.url} lang={ownLang} className={linkCls}>{p.title}</a></li>
            ))}
          </ul>
        </div>
      )}
      {contactEmail && (
        <p className="text-sm">
          <a href={orgContactHref(contactEmail, t("mailSubject", { event: eventTitle }))} className={linkCls}>{t("contact", { team })}</a>
        </p>
      )}
    </section>
  )
}
