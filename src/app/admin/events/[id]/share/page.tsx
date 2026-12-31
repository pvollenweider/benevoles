// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { eventPublicUrl } from "@/lib/urls"
import { isUnlistedPublic, visibilityKey } from "@/lib/event-visibility"
import { liveRoleNames, loadAdminGroupLinks } from "@/lib/group-links-data"
import EventShareLink from "@/components/admin/EventShareLink"
import { registrantWordOf } from "@/lib/registrant-word"
import GroupLinksManager from "@/components/admin/GroupLinksManager"
import HelpLink from "@/components/admin/HelpLink"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("groupLinks"))("page.title") }
}

const linkClass =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * « Partage »: the public link, the links per group (#947) and the code to embed the sign-up in a
 * site. The QR code, the information pages and the volunteer preview are the other pages of the tab.
 */
export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations("groupLinks")
  const tActions = await getTranslations("eventActions")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db } = ctx
  const { id } = await params

  const event = await db.event.findFirst({
    where: { id },
    select: { id: true, slug: true, title: true, kind: true, publicStatus: true, isListed: true, organization: { select: { slug: true, registrantWord: true } } },
  })
  if (!event) notFound()

  const published = event.publicStatus === "published"
  const archived = event.publicStatus === "archived"
  const publicUrl = eventPublicUrl(event.organization.slug, event.slug)
  // The links per group can be prepared before publishing.
  const [groupLinks, roles] = archived ? [[], []] : await Promise.all([loadAdminGroupLinks(db, event), liveRoleNames(db, event.id)])

  return (
    <ViewTexts views={["eventConfirmations", "groupLinks", "shareLink"]}>
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("page.title")}</h1>
        <HelpLink route="/admin/events/[id]/share" />
      </div>

      {isUnlistedPublic(event) && (
        <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2">
          {t.rich("page.unlisted", { visibility: tActions(`visibility.${visibilityKey(event)}`), hint: tActions("visibility.unlistedHint"), strong: (chunks) => <strong>{chunks}</strong> })}
        </p>
      )}

      {archived ? (
        <p className="text-sm text-gray-800">{t("page.archived")}</p>
      ) : (
        <>
          <section aria-labelledby="share-link" className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
            <h2 id="share-link" className="text-base font-semibold text-gray-900">{t("page.eventLink")}</h2>
            {published ? (
              <>
                <EventShareLink url={publicUrl} />
                <p className="text-sm">
                  <a href={publicUrl} target="_blank" rel="noopener" className={linkClass}>
                    {t.rich("page.openPage", { span: (chunks) => <span className="sr-only">{chunks}</span> })}
                    <span aria-hidden="true" className="ml-1 font-normal">↗</span>
                  </a>
                </p>
              </>
            ) : (
              <p className="text-sm text-gray-800">
                {t.rich("page.later", { link: (chunks) => <Link href={`/admin/events/${event.id}/preview`} className={linkClass}>{chunks}</Link> })}
              </p>
            )}
          </section>

          <section aria-labelledby="share-groups" className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
            <h2 id="share-groups" className="text-base font-semibold text-gray-900">{t("page.groups")}</h2>
            <GroupLinksManager
              eventId={event.id}
              roles={roles}
              initialLinks={groupLinks}
              published={published}
              embed={{ publicUrl, eventTitle: event.title, eventSlug: event.slug, eventKind: event.kind, registrantWord: registrantWordOf(event.organization.registrantWord) }}
            />
          </section>
        </>
      )}
    </div>
    </ViewTexts>
  )
}
