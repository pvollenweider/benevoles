import Link from "next/link"
import { redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { formatShortDate } from "@/lib/utils"
import StatusBadge from "@/components/admin/StatusBadge"
import FlashMessage from "@/components/admin/FlashMessage"
import OnboardingChecklist from "@/components/admin/OnboardingChecklist"
import { loadOnboarding } from "@/lib/onboarding-data"
import { isUnlistedPublic } from "@/lib/event-visibility"
import HelpLink from "@/components/admin/HelpLink"
import AnnounceProvider from "@/components/admin/AnnounceProvider"
import ArchiveManyFromList from "@/components/admin/ArchiveManyFromList"
import ArchivedEventsToggle from "@/components/admin/ArchivedEventsToggle"
import UnarchiveButton from "@/components/admin/UnarchiveButton"
import { archivableEvents, ARCHIVE_GROUP_AFTER_DAYS } from "@/lib/attention"
import { orgTimeZone } from "@/lib/time-zone"
import ProposalRejectedNotice from "@/components/admin/ProposalRejectedNotice"
import { proposalExpiry, proposalMoment, proposalSummary } from "@/lib/mcp-change-review"
import type { ProposalPreview } from "@/lib/mcp-change-proposals"

const proposalLinkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

export const dynamic = "force-dynamic"

type EventRowData = {
  id: string; title: string; publicStatus: string; startDate: Date; location: string | null
  isListed: boolean
  shifts: unknown[]; totalRegistered: number; totalCapacity: number; spotsLeft: number
}

function EventRow({ event }: { event: EventRowData }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href={`/admin/events/${event.id}`}
              className="font-semibold text-gray-900 hover:text-blue-600 transition-colors"
            >
              {event.title}
            </Link>
            <StatusBadge status={event.publicStatus} />
            {isUnlistedPublic(event) && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-900">non répertorié</span>
            )}
          </div>
          <p className="text-sm text-gray-500 mt-0.5">
            {formatShortDate(event.startDate)}
            {event.location && ` · ${event.location}`}
          </p>
          <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
            <span>{event.shifts.length} créneau{event.shifts.length > 1 ? "x" : ""}</span>
            <span>{event.totalRegistered}/{event.totalCapacity} inscrits</span>
            {event.spotsLeft > 0 && (
              <span className="text-orange-800 font-medium">{event.spotsLeft} manquant{event.spotsLeft > 1 ? "s" : ""}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {event.publicStatus === "archived" && <UnarchiveButton eventId={event.id} eventTitle={event.title} />}
          <Link
            href={`/admin/events/${event.id}/duplicate`}
            className="text-xs text-gray-600 hover:text-gray-900 border border-gray-200 rounded-lg px-2 py-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Dupliquer<span className="sr-only"> {event.title}</span>
          </Link>
          <Link
            href={`/admin/events/${event.id}`}
            className="text-sm text-blue-600 hover:underline"
          >
            Gérer →
          </Link>
        </div>
      </div>
    </div>
  )
}

export default async function AdminEventsPage({ searchParams }: { searchParams: Promise<{ deleted?: string; proposition?: string }> }) {
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db, organizationId } = ctx
  const { deleted, proposition } = await searchParams

  // Independent reads run together (#1862). New events an assistant proposed (#1742, lot 5b) wait
  // for the organiser's review.
  const [onboarding, org, events, pendingNew] = await Promise.all([
    loadOnboarding(db, organizationId),
    db.organization.findFirst({ where: { id: organizationId }, select: { timeZone: true } }),
    db.event.findMany({
      include: {
        shifts: {
          where: { status: { not: "cancelled" } },
          include: { registrations: { where: { status: "active" }, select: { id: true } } },
        },
      },
      orderBy: { startDate: "desc" },
    }),
    db.mcpChangeProposal.findMany({ where: { eventId: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true, clientName: true, preview: true, createdAt: true, expiresAt: true } }),
  ])

  const enriched = events.map((event) => {
    const totalCapacity = event.shifts.reduce((s, sh) => s + sh.capacity, 0)
    const totalRegistered = event.shifts.reduce((s, sh) => s + sh.registrations.length, 0)
    return { ...event, totalCapacity, totalRegistered, spotsLeft: totalCapacity - totalRegistered }
  })
  // Archived events are folded away (#1634); published events ended for long are offered for
  // archiving together, the same item as the dashboard's.
  const current = enriched.filter((e) => e.publicStatus !== "archived")
  const archived = enriched.filter((e) => e.publicStatus === "archived")
  const toArchive = archivableEvents(enriched, new Date(), orgTimeZone(org))
  const proposals = pendingNew.map((p) => ({
    id: p.id, clientName: p.clientName, summary: proposalSummary(p.preview as ProposalPreview),
    moment: proposalMoment(p.createdAt, orgTimeZone(org)), expires: proposalExpiry(p.expiresAt, orgTimeZone(org)),
  }))

  return (
    <AnnounceProvider>
    <div className="space-y-6">
      {deleted === "1" && <FlashMessage message="Événement supprimé." />}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">Événements</h1>
          <HelpLink route="/admin/events" />
        </div>
        <Link
          href="/admin/events/new"
          className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          + Nouvel événement
        </Link>
      </div>

      {proposition === "rejetee" && <ProposalRejectedNotice message="Événement proposé rejeté. Aucun événement n'a été créé." />}

      {onboarding && <OnboardingChecklist steps={onboarding} viewerRole={ctx.session.user?.role} />}

      {proposals.length > 0 && (
        <section aria-labelledby="events-proposals" className="space-y-2">
          <h2 id="events-proposals" className="text-base font-semibold text-gray-900">Événements proposés par un assistant</h2>
          <p className="text-sm text-gray-800">Aucun n&apos;est encore créé : relisez chaque proposition. Appliquée, elle crée l&apos;événement en brouillon.</p>
          <ul role="list" className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
            {proposals.map((p) => (
              <li key={p.id} className="px-4 py-3 text-sm space-y-1">
                <p className="text-gray-900 break-words">{p.summary}</p>
                <p className="text-gray-900">Proposé par {p.clientName}, le {p.moment}</p>
                <p className="text-gray-700">Supprimée le {p.expires} si elle n&apos;est pas appliquée.</p>
                <p>
                  <Link href={`/admin/events/proposed/${p.id}`} className={proposalLinkClass}>
                    Relire l&apos;événement proposé<span className="sr-only"> : {p.summary} Proposé par {p.clientName} le {p.moment}</span>
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {enriched.length === 0 ? (
        <div className="text-center py-20 px-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-blue-50 mb-5">
            <svg aria-hidden="true" className="w-7 h-7 text-blue-600" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-gray-900 mb-2">Aucun événement pour l'instant</h2>
          <p className="text-sm text-gray-500 max-w-xs mx-auto mb-6">
            Créez votre premier événement pour commencer à gérer les créneaux et les bénévoles.
          </p>
          <Link
            href="/admin/events/new"
            className="inline-flex items-center gap-2 bg-blue-600 text-white text-sm font-semibold px-5 py-2.5 rounded-full hover:bg-blue-700 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800"
          >
            Créer un événement
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Its own heading, so the list does not read as part of the proposals above it. */}
          {proposals.length > 0 && <h2 className="sr-only">Vos événements</h2>}
          {toArchive.length > 0 && (
            <div role="group" aria-label="Événements terminés à archiver" className="bg-white border border-gray-200 rounded-xl p-4 flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-xs text-gray-600">
                  <span className="inline-block rounded-full px-2 py-0.5 font-semibold mr-2 bg-gray-100 text-gray-700">Info</span>
                  {toArchive.length} événements
                </p>
                <p className="text-sm text-gray-900 mt-1">Terminés depuis plus de {ARCHIVE_GROUP_AFTER_DAYS} jours et toujours publiés.</p>
              </div>
              <div className="min-w-0 max-w-full sm:max-w-md w-full sm:w-auto">
                <ArchiveManyFromList events={toArchive} focusId="page-heading" />
              </div>
            </div>
          )}
          <div className="space-y-3">
            {current.map((event) => <EventRow key={event.id} event={event} />)}
          </div>
          {archived.length > 0 && (
            <ArchivedEventsToggle count={archived.length}>
              {archived.map((event) => <EventRow key={event.id} event={event} />)}
            </ArchivedEventsToggle>
          )}
        </div>
      )}
    </div>
    </AnnounceProvider>
  )
}
