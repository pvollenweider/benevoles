// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import { ADMIN_HOME } from "@/lib/admin-next"
import { isFrontDeskRole } from "@/lib/permissions"
import { formatFrontDeskDay, loadFrontDeskAccesses, type FrontDeskEventLink } from "@/lib/front-desk-access"
import HelpLink from "@/components/admin/HelpLink"
import SignOutButton from "@/components/admin/SignOutButton"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("frontDesk"))("page.title"), robots: { index: false, follow: false } }
}

const linkClass =
  "inline-flex items-center min-h-11 px-4 py-2 rounded-xl border border-blue-600 bg-white text-sm font-medium text-blue-700 underline underline-offset-2 break-words hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * The landing page of a front-desk account (#1142), and its only page besides the day-of pages of
 * the events it holds a live grant on: the proxy, the admin layout and every page's loader send it
 * here (src/lib/front-desk-pages.ts). It lists the person's live accesses, with nothing of the
 * organisation they cannot open, and lets them sign out.
 */
export default async function FrontDeskPage() {
  const t = await getTranslations("frontDesk")
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  // Anyone else has the admin itself (or the second-factor step it leads to).
  if (!isFrontDeskRole(session.user.role)) redirect(ADMIN_HOME)

  const adminUserId = session.user.id
  const organizationId = session.user.organizationId
  // A dedicated loader, never getOrgContext: the role is no administrator of the organisation.
  const accesses = adminUserId && organizationId
    ? await loadFrontDeskAccesses({ adminUserId, organizationId, now: new Date() })
    : []

  // The stored calendar days (UTC).
  const datesOf = (access: FrontDeskEventLink) => {
    const [start, end] = [formatFrontDeskDay(access.startDate), formatFrontDeskDay(access.endDate)]
    return start === end ? t("dates.one", { date: start }) : t("dates.several", { start, end })
  }

  const accessLink = (access: FrontDeskEventLink) => (
    <Link href={`/admin/front-desk/events/${encodeURIComponent(access.eventId)}`} className={linkClass}>
      {t("page.open", { event: access.eventTitle, dates: datesOf(access) })}
    </Link>
  )

  return (
    <ViewTexts views={["frontDesk"]}>
    <main id="main" tabIndex={-1} className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-6 focus:outline-none">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">{t("page.title")}</h1>
          <HelpLink route="/admin/front-desk" />
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5">
          {accesses.length === 0 ? (
            <p className="text-sm text-gray-700">{t("page.none")}</p>
          ) : accesses.length === 1 ? (
            <p>{accessLink(accesses[0])}</p>
          ) : (
            <ul role="list" className="space-y-3">
              {accesses.map((access) => <li key={access.accessId}>{accessLink(access)}</li>)}
            </ul>
          )}
          <SignOutButton />
        </div>
      </div>
    </main>
    </ViewTexts>
  )
}
