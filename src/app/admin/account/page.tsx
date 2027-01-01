// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"
import Link from "next/link"
import { requestSession } from "@/lib/request-session"
import ChangePasswordForm from "@/components/admin/ChangePasswordForm"
import HelpLink from "@/components/admin/HelpLink"
import { hasLevel, isFrontDeskRole } from "@/lib/permissions"
import { FRONT_DESK_HOME } from "@/lib/front-desk-pages"
import AccountLanguageForm from "@/components/admin/AccountLanguageForm"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import { offeredLanguages } from "@/i18n/offered-languages"
import TeamCalendarCard from "@/components/admin/TeamCalendarCard"
import { teamCalendarAddress } from "@/lib/team-calendar-server"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"

// The signed-in admin's own account, reached from the user menu in the top bar (it used to be a
// "Mon compte" block at the bottom of the organization settings). Super admins have their own
// profile page, which also lets them change their email.
export default async function AccountPage() {
  const t = await getTranslations("account")
  const session = await requestSession()
  if (!session) redirect("/admin/login")
  if (session.user?.role === "super_admin") redirect("/super-admin/profile")
  // Front desk (#1142): its landing page is the only admin page it opens. Any other role that is
  // no admin level has no account page either.
  if (isFrontDeskRole(session.user?.role)) redirect(FRONT_DESK_HOME)
  if (!hasLevel(session.user?.role, "organizer")) redirect("/admin/login")
  const { id, organizationId } = session.user ?? {}
  const languages = organizationId ? offeredLanguages({ id: organizationId }) : []
  const calendarAddress = id && organizationId ? await teamCalendarAddress(id, organizationId) : null

  return (
    <ViewTexts views={["account", "passwordRules", "teamCalendar"]}>
    <div className="space-y-5 max-w-xl">
      <div>
        <Link href="/admin/events" className="text-sm text-blue-600">{t("backToEvents")}</Link>
        <h1 className="text-xl font-bold text-gray-900 mt-1">{t("title")}</h1>
        <HelpLink route="/admin/account" />
        <p className="text-sm text-gray-500">
          {session.user?.name} · {session.user?.email}
        </p>
      </div>

      <section aria-labelledby="password-heading" className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 id="password-heading" className="text-sm font-semibold text-gray-900 mb-4">{t("password.title")}</h2>
        <p className="text-xs text-gray-600 mb-4">
          {t("password.hint")}
        </p>
        <ChangePasswordForm email={session.user?.email ?? ""} />
      </section>

      {id && organizationId && languages.length > 0 && <AccountLanguageForm initialLanguage={session.user?.language ?? null} offered={[DEFAULT_LOCALE, ...languages]} />}

      {/* The organisers' calendar of every event (#1938): an account of the organisation only. */}
      {id && organizationId && <TeamCalendarCard initialAddress={calendarAddress} />}
    </div>
    </ViewTexts>
  )
}
