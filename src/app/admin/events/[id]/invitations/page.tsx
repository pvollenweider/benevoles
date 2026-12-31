import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import InvitationsManager from "@/components/admin/InvitationsManager"
import HelpLink from "@/components/admin/HelpLink"
import { REMIND_COOLDOWN_MS, emailedWithin } from "@/lib/invitation-sending"
import { sortTags } from "@/lib/sort-tags"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("invitations"))("title") }
}

export default async function EventInvitationsPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const t = await getTranslations("invitations")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db, organizationId } = ctx

  const { id } = await params

  const event = await db.event.findFirst({
    where: { id },
    select: { id: true, title: true, slug: true, startDate: true },
  })
  if (!event) notFound()

  const [invites, volunteers] = await Promise.all([
    db.memberInvite.findMany({
      where: { eventId: id },
      include: {
        volunteer: { select: { id: true, firstName: true, lastName: true, email: true, tags: true, active: true } },
      },
      orderBy: { sentAt: "desc" },
    }),
    db.volunteer.findMany({
      where: { active: true },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    }),
  ])

  const volunteerEmails = invites
    .map((i) => i.volunteer.email)
    .filter((e): e is string => !!e)

  const registrations = volunteerEmails.length
    ? await db.registration.findMany({
        where: {
          eventId: id,
          status: "active",
          volunteer: { email: { in: volunteerEmails } },
          // Defense in depth: ensure the registration belongs to this org
          // even if someone bypasses the helper's where injection.
          event: { organizationId },
        },
        select: { volunteer: { select: { email: true } } },
      })
    : []
  const registeredEmails = new Set(registrations.map((r) => r.volunteer.email).filter((e): e is string => !!e))

  // Invited or reminded less than 48 h ago (#1105): « Relancer » leaves them out. Computed here, with
  // the server's clock, so the page renders the same count it was given.
  const now = new Date()

  const allTags = new Set<string>()
  for (const v of volunteers) for (const t of v.tags) allTags.add(t)

  return (
    <ViewTexts views={["invitations", "registrationConfirmations"]}>
    <div className="space-y-5">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <HelpLink route="/admin/events/[id]/invitations" />
      </div>

      <InvitationsManager
        eventId={id}
        members={volunteers.map((v) => ({
          id: v.id,
          firstName: v.firstName,
          lastName: v.lastName,
          email: v.email,
          tags: v.tags,
        }))}
        allTags={sortTags(allTags)}
        invites={invites.map((i) => ({
          id: i.id,
          sentAt: i.sentAt.toISOString(),
          usedAt: i.usedAt?.toISOString() ?? null,
          declinedAt: i.declinedAt?.toISOString() ?? null,
          volunteerId: i.volunteer.id,
          firstName: i.volunteer.firstName,
          lastName: i.volunteer.lastName,
          email: i.volunteer.email,
          tags: i.volunteer.tags,
          registered: i.volunteer.email ? registeredEmails.has(i.volunteer.email) : false,
          recentlyContacted: emailedWithin(i, now, REMIND_COOLDOWN_MS),
        }))}
      />
    </div>
    </ViewTexts>
  )
}
