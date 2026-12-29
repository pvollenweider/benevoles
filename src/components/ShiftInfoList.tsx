// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useLocale, useMessages } from "next-intl"
import { frenchLang } from "@/i18n/locales"
import { onSiteContact, readBeforePages, shiftInfoLines, showsDayContact, type ShiftInfo } from "@/lib/shift-info"
import PhoneLink from "@/components/PhoneLink"
import ReadBeforeLinks from "@/components/ReadBeforeLinks"
import MapLink from "@/components/MapLink"
import EmergencyNote from "@/components/EmergencyNote"

/**
 * Place, contact and instructions of a shift (#397), as a description list. Renders nothing
 * when the shift has no practical info. A phone number is a link, so it can be tapped. The
 * event's day-of contact (#560) stands in for a shift without a contact, with the emergency
 * note; the role's sector leaders are named, never with their contact details.
 */
export default function ShiftInfoList({ info, className = "" }: { info: ShiftInfo; className?: string }) {
  const texts = useMessages().shiftInfo
  const ownLang = frenchLang(useLocale())
  const lines = shiftInfoLines(info, texts)
  const pages = readBeforePages(info)
  if (lines.length === 0 && pages.length === 0) return null
  const contact = onSiteContact(info)
  /** The place and the instructions are the association's own words. */
  const own = (text: string) => (ownLang && text !== texts.meetingPoint ? <span lang={ownLang}>{text}</span> : text)
  return (
    <div className={className}>
      <dl className="space-y-0.5">
        {lines.map((l) => (
          <div key={l.kind} className="flex flex-wrap gap-x-1">
            <dt className="font-medium">{l.label}{texts.colon.trimEnd()}</dt>
            <dd className="min-w-0 break-words">
              {(l.kind === "contact" || l.kind === "dayContact") && contact?.phone ? (
                <>
                  {contact.name && <>{contact.name}, </>}
                  <PhoneLink name={contact.name} phone={contact.phone} />
                </>
              ) : l.href ? (
                <>
                  {own(l.text)}{" "}
                  <MapLink href={l.href} place={l.text} />
                </>
              ) : l.kind === "place" || l.kind === "instructions" ? own(l.text) : l.text}
            </dd>
          </div>
        ))}
      </dl>
      {/* The pages attached to the shift's poste (#1324), after the practical info, never a dt/dd. */}
      <ReadBeforeLinks pages={pages} label={texts.readBefore} className="mt-1" />
      {showsDayContact(lines) && <EmergencyNote className="mt-1" />}
    </div>
  )
}
