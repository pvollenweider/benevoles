import { redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import MembersManager from "@/components/admin/MembersManager"
import { defaultPeriod, localToday } from "@/lib/volunteer-hours"
import { loadMemberListHours } from "@/lib/member-list-hours-data"
import { orgTimeZone } from "@/lib/time-zone"
import { SEARCH_MAX_LENGTH } from "@/lib/admin-search"
import { loadAddressStatuses } from "@/lib/delivery-outcomes-data"
import { serializeAddressStatus } from "@/lib/address-status"
import { addressHash } from "@/lib/notifications/smtp-outcome"
import { env } from "@/lib/env"
import { countDuplicatePairs } from "@/lib/member-duplicates-data"
import { loadMemberDeletionFacts } from "@/lib/member-deletion-data"
import { MEMBER_DELETION_REASON } from "@/lib/member-deletion"
import { memberRecordState } from "@/lib/member-record-state"
import HelpLink from "@/components/admin/HelpLink"
import InviteToEventMenu from "@/components/admin/InviteToEventMenu"
import { eventDatesLabel } from "@/lib/event-nav"
import { inviteTargetsWhere } from "@/lib/invite-targets"
import { sortTags } from "@/lib/sort-tags"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; verify?: string | string[]; edit?: string | string[]; deleted?: string | string[] }> }) {
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db } = ctx
  const { q, verify, edit, deleted } = await searchParams
  const initialSearch = (Array.isArray(q) ? q[0] : q)?.slice(0, SEARCH_MAX_LENGTH).trim() || undefined
  // From the dashboard's attention item (#599): land on the members list with the filter already on.
  const initialAddressToVerify = (Array.isArray(verify) ? verify[0] : verify) === "1"
  // From the member activity page's « Modifier l'adresse » action (#599): open the edit form at once.
  const initialEditId = (Array.isArray(edit) ? edit[0] : edit) || undefined
  // From the member page's own « Supprimer » action (#667): that page navigates here once the
  // record is gone — there is nothing left on it to announce from — carrying the deleted person's
  // name so this page can announce the outcome instead.
  const initialDeletedName = (Array.isArray(deleted) ? deleted[0] : deleted)?.slice(0, 200) || undefined

  // Independent reads run together (#1862); the filter's tags come from the rows already loaded
  // instead of a second read of every member.
  const [volunteers, org, duplicatesCount] = await Promise.all([
    db.volunteer.findMany({
      orderBy: [{ active: "desc" }, { lastName: "asc" }, { firstName: "asc" }],
    }),
    db.organization.findUnique({ where: { id: ctx.organizationId }, select: { timeZone: true } }),
    // « Doublons possibles » (#601): count only, for the header link — the full pairs are loaded by
    // /admin/members/duplicates itself.
    countDuplicatePairs(db, ctx.organizationId),
  ])
  const allTags = sortTags(volunteers.flatMap((v) => v.tags))
  const timeZone = orgTimeZone(org)
  const today = localToday(new Date(), timeZone)
  const [inviteTargets, addressStatuses, hours, deletionFacts] = await Promise.all([
    // « Inviter à un événement » (#1098): the published events not over yet in the organisation's
    // zone, soonest first (db is scoped to this organisation).
    db.event.findMany({
      where: inviteTargetsWhere(today),
      select: { id: true, title: true, startDate: true, endDate: true },
      orderBy: [{ startDate: "asc" }, { title: "asc" }],
    }),
    loadAddressStatuses(
      ctx.organizationId,
      volunteers.map((v) => ({ id: v.id, addressHash: v.email ? addressHash(v.email, env.AUTH_SECRET) : null })),
    ),
    // « Heures prévues », « Heures attestées », « Dernière participation »: active registrations on a
    // shift that was never cancelled (#557, same rule as the certificate, #556), across every event
    // of the organisation, not one at a time: an admin-only recognition figure, deliberately kept
    // off the volunteer-facing PDF export. Read a batch of members at a time (#1369): only the
    // totals are kept, never the organisation's whole history in memory.
    loadMemberListHours(db, volunteers.map((v) => v.id), timeZone, today),
    // Whether each member can be permanently deleted (#667), and how many registrations it has
    // (reused by the bulk deletion's deactivation checkbox, #1307): one extra query for the whole list.
    loadMemberDeletionFacts(
      db,
      volunteers.map((v) => ({ id: v.id, active: v.active, mergedIntoId: v.mergedIntoId })),
    ),
  ])

  // Absorbed or erased records (#1014): what they are, and for an absorbed one the record it went
  // into (end of the merge chain) and the day the daily cleanup deletes it.
  const byId = new Map(volunteers.map((v) => [v.id, v]))

  return (
    <ViewTexts views={["memberConfirmations", "memberForm", "memberImport", "memberRecord", "members"]}>
    <MembersManager
      initialMembers={volunteers.map((v) => {
        // « Heures prévues » over every confirmed shift, past and upcoming; « Heures attestées » the
        // ones with a presence; « Dernière participation » on the past ones (memberListHours).
        const { plannedMinutes, attestedMinutes, endedEarlyCount, lastShiftDate, lastPresenceDate } = hours.get(v.id)!
        return {
          id: v.id,
          firstName: v.firstName,
          lastName: v.lastName,
          email: v.email,
          phone: v.phone,
          tags: v.tags,
          active: v.active,
          notes: v.notes,
          availabilityPeriods: v.availabilityPeriods,
          availabilityNote: v.availabilityNote,
          hoursTotal: plannedMinutes / 60,
          hoursAttested: attestedMinutes / 60,
          participationsEndedEarly: endedEarlyCount,
          lastShiftDate,
          lastPresenceDate,
          addressStatus: serializeAddressStatus(addressStatuses.get(v.id) ?? { kind: "ok" }),
          deletion: deletionFacts.get(v.id)?.eligibility ?? { eligible: false, reason: MEMBER_DELETION_REASON.active },
          registrationCount: deletionFacts.get(v.id)?.registrationCount ?? 0,
          record: memberRecordState(v, byId, timeZone),
        }
      })}
      allTags={allTags}
      initialSearch={initialSearch}
      initialAddressToVerify={initialAddressToVerify}
      initialEditId={initialEditId}
      initialDeletedName={initialDeletedName}
      defaultHoursPeriod={defaultPeriod(new Date(), timeZone)}
      duplicatesCount={duplicatesCount}
      helpLink={<HelpLink route="/admin/members" />}
      inviteMenu={<InviteToEventMenu events={inviteTargets.map((e) => ({
        id: e.id, title: e.title, dateLabel: eventDatesLabel(e.startDate.toISOString(), e.endDate.toISOString()),
      }))} />}
    />
    </ViewTexts>
  )
}
