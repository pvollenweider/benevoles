import { redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { formatShortDate } from "@/lib/utils"
import OnboardingChecklist from "@/components/admin/OnboardingChecklist"
import { loadOnboarding } from "@/lib/onboarding-data"
import AttentionList from "@/components/admin/AttentionList"
import { loadAttention } from "@/lib/attention-data"
import HelpLink from "@/components/admin/HelpLink"
import AnnounceProvider from "@/components/admin/AnnounceProvider"
import Link from "next/link"
import { pluralSuffix } from "@/lib/plural";

export const dynamic = "force-dynamic"

export default async function DashboardPage() {
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db, organizationId } = ctx
  const [onboarding, attention] = await Promise.all([loadOnboarding(db, organizationId), loadAttention(db, organizationId)])

  const now = new Date()

  const [events, volunteers, volunteersResult] = await Promise.all([
    db.event.findMany({
      include: {
        shifts: {
          where: { status: { not: "cancelled" } },
          include: { registrations: { where: { status: "active" } } },
        },
      },
      orderBy: { startDate: "desc" },
    }),
    db.volunteer.findMany({ select: { id: true, email: true, active: true } }),
    db.registration.findMany({
      where: { status: "active" },
      select: { volunteerId: true },
      distinct: ["volunteerId"],
    }),
  ])

  const totalEvents = events.length
  const publishedEvents = events.filter((e) => e.publicStatus === "published").length
  const upcomingEvents = events.filter(
    (e) => e.publicStatus === "published" && e.endDate >= now
  ).length

  const totalCapacity = events.reduce(
    (sum, e) => sum + e.shifts.reduce((s, sh) => s + sh.capacity, 0),
    0
  )
  const totalRegistered = events.reduce(
    (sum, e) => sum + e.shifts.reduce((s, sh) => s + sh.registrations.length, 0),
    0
  )
  const fillRate = totalCapacity > 0 ? Math.round((totalRegistered / totalCapacity) * 100) : 0

  const totalMembers = volunteers.length
  const membersWithEmail = volunteers.filter((v) => v.email).length
  const membersWithoutEmail = totalMembers - membersWithEmail
  const totalVolunteers = volunteersResult.length

  // Events with at least 1 shift, capped at 10 for display (already sorted desc by startDate)
  const eventsWithShifts = events
    .filter((e) => e.shifts.length > 0)
    .slice(0, 10)

  return (
    <div className="space-y-8">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">Tableau de bord</h1>
        <HelpLink route="/admin/dashboard" />
      </div>
      {onboarding && <OnboardingChecklist steps={onboarding} viewerRole={ctx.session.user?.role} />}

      {/* « L'archiver » archives in place (#1098): its outcome is voiced from here. */}
      <AnnounceProvider>
        <AttentionList items={attention} />
      </AnnounceProvider>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <BigStatCard label="Événements" value={totalEvents} sub={`${publishedEvents} publié${pluralSuffix(publishedEvents)} · ${upcomingEvents} à venir`} />
        <BigStatCard label="Bénévoles inscrits" value={totalRegistered} sub={`${totalVolunteers} bénévole${pluralSuffix(totalVolunteers)} unique${pluralSuffix(totalVolunteers)}`} />
        <BigStatCard label="Taux de remplissage" value={`${fillRate} %`} sub={`${totalRegistered}/${totalCapacity} places`} />
        <BigStatCard label="Membres" value={totalMembers} sub={`${membersWithEmail} avec email`} />
      </div>

      {/* Fill rate per event */}
      {eventsWithShifts.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-gray-700 mb-3">
            Remplissage par événement
          </h2>
          {/* role="list": Safari/VoiceOver drops list semantics once Tailwind removes the bullets. */}
          <ul role="list" className="space-y-2">
            {eventsWithShifts.map((event) => {
              const cap = event.shifts.reduce((s, sh) => s + sh.capacity, 0)
              const reg = event.shifts.reduce((s, sh) => s + sh.registrations.length, 0)
              const pct = cap > 0 ? Math.round((reg / cap) * 100) : 0
              const barColor =
                pct >= 75 ? "bg-green-500" :
                pct >= 50 ? "bg-yellow-400" :
                pct >= 25 ? "bg-orange-400" :
                "bg-red-400"
              const countColor =
                pct >= 75 ? "text-green-700" :
                pct >= 50 ? "text-yellow-700" :
                pct >= 25 ? "text-orange-800" :
                "text-red-600"
              return (
                // The whole card opens the event (#1098): the title is the link, stretched over the
                // card; the date and the count stay outside its name.
                <li key={event.id} className="relative bg-white border border-gray-200 rounded-xl p-4 hover:border-gray-300 hover:bg-gray-50 has-[a:focus-visible]:outline has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-blue-600">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        <Link href={`/admin/events/${event.id}`} className="text-gray-900 underline-offset-2 hover:underline focus:outline-hidden after:absolute after:inset-0 after:rounded-xl">
                          {event.title}
                        </Link>
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">{formatShortDate(event.startDate)}</p>
                    </div>
                    <span className={`text-xs font-semibold tabular-nums whitespace-nowrap ${countColor}`}>
                      {reg}/{cap} inscrits
                    </span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.max(pct, reg > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {/* Members */}
      <section>
        <h2 className="text-sm font-semibold text-gray-700 mb-3">
          Membres
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-gray-200 rounded-xl p-4 text-center">
            <p className="text-2xl font-bold text-gray-900">{totalMembers}</p>
            <p className="text-xs text-gray-500 mt-1">Total</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl p-4 text-center">
            <p className="text-2xl font-bold text-green-700">{membersWithEmail}</p>
            <p className="text-xs text-gray-500 mt-1">Avec email</p>
          </div>
          <div className={`rounded-xl border p-4 text-center ${membersWithoutEmail > 0 ? "bg-orange-50 border-orange-200" : "bg-white border-gray-200"}`}>
            <p className={`text-2xl font-bold ${membersWithoutEmail > 0 ? "text-orange-700" : "text-gray-900"}`}>{membersWithoutEmail}</p>
            <p className="text-xs text-gray-500 mt-1">Sans email (ne peuvent pas recevoir d&apos;invitations)</p>
          </div>
        </div>
      </section>
    </div>
  )
}

function BigStatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 text-center">
      <p className="text-3xl font-bold text-gray-900">{value}</p>
      <p className="text-sm font-medium text-gray-700 mt-1">{label}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  )
}
