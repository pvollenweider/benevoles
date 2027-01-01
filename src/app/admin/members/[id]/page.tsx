// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { getOrgContext } from "@/lib/auth-guard"
import { loadMemberActivity } from "@/lib/member-activity-data"
import { activitySummary, memberTimeline } from "@/lib/member-activity"
import { orgTimeZone } from "@/lib/time-zone"
import { loadAddressStatuses } from "@/lib/delivery-outcomes-data"
import { addressHash } from "@/lib/notifications/smtp-outcome"
import { addressStatusSentence } from "@/lib/address-status"
import { env } from "@/lib/env"
import { loadMemberDeletionEligibility } from "@/lib/member-deletion-data"
import MemberDeleteAction from "@/components/admin/members/MemberDeleteAction"
import MemberEraseAction, { type MemberErasureState } from "@/components/admin/members/MemberEraseAction"
import { loadMemberErasurePreview } from "@/lib/member-erasure-transaction"
import { loadMemberRecordState } from "@/lib/member-record-state-data"
import { activityTitle, formatRecordDay, recordSubject } from "@/lib/member-record-state"
import MergedSentenceView from "@/components/admin/members/MergedSentenceView"
import HelpLink from "@/components/admin/HelpLink"
import MemberAbsences from "@/components/admin/members/MemberAbsences"
import { currentAbsences } from "@/lib/volunteer-absence-db"
import { todayInZone } from "@/lib/volunteer-absence"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const t = await getTranslations("memberActivity")
  const ctx = await getOrgContext()
  if (!ctx) return { title: t("title.any") }
  const { id } = await params
  const m = await ctx.db.volunteer.findFirst({ where: { id }, select: { firstName: true, lastName: true, mergedIntoId: true } })
  // An absorbed record has no name left (#1014).
  return { title: m ? (m.mergedIntoId ? t("title.merged") : t("title.name", { firstName: m.firstName, lastName: m.lastName })) : t("title.any") }
}

/** A member's factual chronology (#488): no score, only what happened, with the event. */
export default async function MemberActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations("memberActivity")
  const tFacts = await getTranslations("memberFacts")
  const tShared = await getTranslations("organiserCommon")
  const tRecord = await getTranslations("memberRecord")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { id } = await params
  const data = await loadMemberActivity(ctx.db, id)
  if (!data) notFound()
  const org = await ctx.db.organization.findUnique({ where: { id: ctx.organizationId }, select: { timeZone: true } })
  const timeZone = orgTimeZone(org)
  const facts = memberTimeline(tFacts, data.sources)
  const when = (d: Date) => dateText(d, currentLocale(), { timeZone, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
  const fmtDay = (d: Date) => dateText(d, currentLocale(), { timeZone, day: "numeric", month: "long", year: "numeric" })
  const { member } = data
  // Absorbed by a merge or erased (#1014): said in one sentence below the heading.
  const record = (await loadMemberRecordState(ctx.db, member.id, timeZone)) ?? { kind: "ordinary" as const }
  const merged = record.kind === "merged" ? record : null
  const title = merged
    ? activityTitle(tRecord, recordSubject(tRecord, record, member.firstName, member.lastName, formatRecordDay))
    : activityTitle(tRecord, `${member.firstName} ${member.lastName}`)

  // Whether the member's current address needs checking (#599), same rule as the members list.
  const statuses = await loadAddressStatuses(ctx.organizationId, [
    { id: member.id, addressHash: member.email ? addressHash(member.email, env.AUTH_SECRET) : null },
  ])
  const status = statuses.get(member.id) ?? { kind: "ok" as const }
  const statusSentence = addressStatusSentence(tShared, status, fmtDay)
  const deletion = (await loadMemberDeletionEligibility(ctx.db, member.id)) ?? { eligible: false as const, reason: "notFound" as const }
  // Erasure of personal data (#516): the counts of the confirmation's recap, or why it can't apply.
  const erasurePreview = await loadMemberErasurePreview(ctx.db, member.id)
  const erasedRow = await ctx.db.volunteer.findFirst({ where: { id: member.id }, select: { erasedAt: true } })
  const erased = !!erasedRow?.erasedAt
  const erasure: MemberErasureState = erased
    ? { kind: "erased", erasedAt: erasedRow!.erasedAt!.toISOString() }
    : erasurePreview?.eligible
      ? { kind: "eligible", counts: erasurePreview.counts }
      : { kind: "refused", reason: erasurePreview && !erasurePreview.eligible ? erasurePreview.reason : "notFound" as const }
  // Long absences (#1923, lot 5c): none for an erased or absorbed record, which has no future.
  const now = new Date()
  const absences = !erased && !merged ? await currentAbsences({ volunteerId: member.id, organizationId: ctx.organizationId }, timeZone, now) : []
  // Regular sign-ups are mentioned in the absence texts only for a member who has some (#1923).
  const hasSeries = !erased && !merged && (await ctx.db.registrationSeries.count({ where: { volunteerId: member.id, status: { in: ["active", "pending"] } } })) > 0

  return (
    <ViewTexts views={["memberAbsences", "memberActivity", "memberConfirmations", "memberRecord"]}>
    <div className="space-y-6 max-w-2xl">
      <div>
        <Link href="/admin/members" className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <span aria-hidden="true">← </span>{t("members")}
        </Link>
        <h1 className="text-2xl font-bold text-gray-900 mt-1">{title}</h1>
        <HelpLink route="/admin/members/[id]" />
        {/* The contact line says nothing useful on an archived record (#1014): the block below does. */}
        {record.kind === "ordinary" && <p className="text-sm text-gray-700 mt-1">{member.email ?? t("noEmail")}{member.active ? "" : t("inactive")}</p>}
        <p className="text-sm text-gray-700 mt-2">{activitySummary(tFacts, data.sources)}</p>
        {merged && (
          // Static page content, not role="status" (same reasoning as the address block below).
          <p className="mt-3 rounded-xl border border-gray-300 bg-gray-50 px-4 py-3 text-sm text-gray-800 forced-colors:border-[CanvasText]">
            <MergedSentenceView state={merged} where="page" />
          </p>
        )}
        {statusSentence && (
          // Not role="status": this block is part of the page's own initial content, read in
          // document order like the rest — role="status" is for a region whose content changes
          // after the page has already loaded, which this never does.
          <div
            className={`mt-3 rounded-xl border px-4 py-3 text-sm forced-colors:border-[CanvasText] ${
              status.kind === "to_verify" ? "bg-amber-50 border-amber-300 text-amber-900" : "bg-gray-50 border-gray-300 text-gray-800"
            }`}
          >
            <p className="font-medium"><span aria-hidden="true">⚠ </span>{statusSentence}</p>
            {status.kind === "to_verify" && (
              <p className="mt-2 space-x-3">
                <Link href={`/admin/members?edit=${member.id}`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {t.rich("editAddress", { firstName: member.firstName, lastName: member.lastName, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                </Link>
                <Link href={`/admin/members?q=${encodeURIComponent(`${member.firstName} ${member.lastName}`)}`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                  {t.rich("findDuplicate", { firstName: member.firstName, lastName: member.lastName, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                </Link>
              </p>
            )}
          </div>
        )}
        <p className="text-xs text-gray-600 mt-2">
          {t("intro")}
        </p>
        {!erased && !merged && <p className="mt-3 space-x-4">
          <Link href={`/admin/members/${member.id}/certificate`} className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("certificate")}
          </Link>
          <Link href={`/admin/members/${member.id}/merge`} className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t.rich("merge", { span: (chunks) => <span className="sr-only">{chunks}</span> })}
          </Link>
        </p>}
        {/* Permanent deletion (#667): a button only when eligible, a plain-words explanation
            otherwise — never a dead button. */}
        {/* An absorbed record (#1014): neither deleted nor erased by hand, the sentence above says why. */}
        {!erased && !merged && <div className="mt-3">
          <MemberDeleteAction memberId={member.id} memberName={`${member.firstName} ${member.lastName}`} deletion={deletion} />
        </div>}
        {/* Erasure of personal data (#516): always in this same slot, so the notice that replaces
            the button after an erasure keeps the focus across the page refresh. */}
        {!merged && <div className="mt-3">
          <MemberEraseAction memberId={member.id} memberName={`${member.firstName} ${member.lastName}`} erasure={erasure} timeZone={timeZone} />
        </div>}
      </div>
      {!erased && !merged && (
        <MemberAbsences memberId={member.id} memberName={`${member.firstName} ${member.lastName}`} today={todayInZone(now, timeZone)} initialAbsences={absences} hasEmail={!!member.email} hasSeries={hasSeries} />
      )}
      <h2 id="chronologie" className="sr-only">{t("timeline")}</h2>
      {facts.length === 0 ? (
        <p className="text-sm text-gray-700">{t("nothing")}</p>
      ) : (
        <ol role="list" aria-labelledby="chronologie" className="space-y-2">
          {facts.map((f, i) => (
            <li key={`${f.kind}-${f.at.getTime()}-${i}`} className="bg-white rounded-xl border border-gray-200 px-4 py-3">
              <p className="text-sm text-gray-900">{f.text}</p>
              <p className="text-xs text-gray-700 mt-0.5">
                <time dateTime={f.at.toISOString()}>{when(f.at)}</time>
                {f.eventId && (
                  <>
                    {" · "}
                    <Link href={`/admin/events/${f.eventId}`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">{f.eventTitle}</Link>
                  </>
                )}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
    </ViewTexts>
  )
}
