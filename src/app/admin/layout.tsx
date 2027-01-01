import { getTranslations } from "next-intl/server"
import { requestSession } from "@/lib/request-session"
// Reads the Organization row (name for the header), not a tenant-scoped model.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import { PENDING_ORG_WHERE } from "@/lib/org-review"
import { resolveSuperAdminOrg } from "@/lib/auth-guard"
import AdminNav from "@/components/admin/AdminNav"
import LanguageCatchUp from "@/components/admin/LanguageCatchUp"
import { currentLocale } from "@/i18n/current"
import { LOCALE_COOKIE } from "@/i18n/locales"
import { organiserLanguage } from "@/i18n/page-languages"
import ViewTexts from "@/i18n/ViewTexts"
import LanguageSwitch from "@/components/LanguageSwitch"
import SkipLink, { MAIN_CONTENT_ID } from "@/components/admin/SkipLink"
import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { REQUEST_PATH_HEADER } from "@/lib/admin-next"
import { isFrontDeskRole } from "@/lib/permissions"
import { frontDeskRedirect } from "@/lib/front-desk-pages"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("adminShell")
  const session = await requestSession()

  // Signed out, or a super admin still to give the second factor (pentest F6): no navigation, the
  // page is the login or the two-factor step (the proxy sends every other admin page there).
  if (!session || session.secondFactor?.pending) {
    const changed = (await getTranslations("footer"))("languageChanged")
    // The language link of the pages opened signed out (#1981); the page below fills the rest of the screen.
    return (
      <ViewTexts>
        <div className="flex flex-1 flex-col bg-gray-50 has-[button[lang]]:[&_main]:min-h-[calc(100vh-3.5rem)]">
          <LanguageSwitch changed={changed} className="justify-end px-4 pt-4 text-sm text-gray-700" />
          {children}
        </div>
      </ViewTexts>
    )
  }

  // Front desk (#1142): an account limited to one event is no administrator of the organisation.
  // No navigation, no organisation name, no banner: only the page, which is its landing page or a
  // session-less one (src/lib/front-desk-pages.ts); any other admin page asked for is refused here
  // too, besides the proxy and each page's own loader. Nothing of the organisation is read.
  if (isFrontDeskRole(session.user?.role)) {
    const path = (await headers()).get(REQUEST_PATH_HEADER)
    const target = path ? frontDeskRedirect(path) : null
    if (target) redirect(target)
    return <ViewTexts>{children}</ViewTexts>
  }

  let orgName: string | undefined
  let pending = false
  let organizationId = session.user?.organizationId
  if (!organizationId && session.user?.role === "super_admin") {
    organizationId = await resolveSuperAdminOrg()
  }
  if (organizationId) {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, publicationApprovedAt: true, outboundEmailApprovedAt: true },
    })
    orgName = org?.name
    // #810: a space created by self-service sign-up, awaiting the operator's validation.
    pending = !!org && (org.publicationApprovedAt === null || org.outboundEmailApprovedAt === null)
  }

  // The super admin's menu says how many spaces wait for a validation (#810), here as elsewhere.
  const pendingSpaces = session.user?.role === "super_admin" ? await prisma.organization.count({ where: PENDING_ORG_WHERE }) : 0

  const otherLanguage = session.user && organiserLanguage(session.user, (await headers()).get("accept-language"), (await cookies()).get(LOCALE_COOKIE)?.value) !== currentLocale()

  // Printed admin pages (the certificate, #965) hold only their content: no navigation, banner or
  // grey page background on paper.
  return (
    <ViewTexts views={["adminNavigation"]}>
    <div className="min-h-screen bg-gray-50 print:min-h-0 print:bg-white">
      {otherLanguage && <LanguageCatchUp />}
      <SkipLink>{t("skip")}</SkipLink>
      <AdminNav userName={session.user?.name ?? t("account")} role={session.user?.role} orgName={orgName} pendingSpaces={pendingSpaces} />
      {pending && (
        <section aria-label={t("pending.title")} className="bg-amber-50 border-b border-amber-200 px-4 py-3 print:hidden">
          <p className="max-w-5xl mx-auto text-sm text-amber-950">
            {t("pending.text")}
          </p>
        </section>
      )}
      {/* A data-heavy list (the members table, #1102) marks its root with data-admin-wide: <main>
          widens to max-w-7xl for it. The top bar and the banner keep max-w-5xl, a stable
          navigation on every page. Never capped on paper. */}
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="max-w-5xl has-[[data-admin-wide]]:max-w-7xl mx-auto px-4 py-6 focus:outline-none print:max-w-none print:has-[[data-admin-wide]]:max-w-none print:p-0">{children}</main>
    </div>
    </ViewTexts>
  )
}
