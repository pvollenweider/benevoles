import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"
import { headers } from "next/headers"
import Link from "next/link"
import { getOrgContext } from "@/lib/auth-guard"
import AdminsManager from "@/components/admin/AdminsManager"
import OrgNameForm from "@/components/admin/OrgNameForm"
import OrgLogoForm from "@/components/admin/OrgLogoForm"
import { ORG_LOGO_SELECT, orgLogoOf } from "@/lib/org-logo"
import { registrantWordOf } from "@/lib/registrant-word"
import { orgHomeTitle } from "@/lib/share-sentences"
import OrgRegistrantWordForm from "@/components/admin/OrgRegistrantWordForm"
import OrgEventKindDefaultForm from "@/components/admin/OrgEventKindDefaultForm"
import { eventKindOf } from "@/lib/event-kind"
import OrgPublicTitleForm from "@/components/admin/OrgPublicTitleForm"
import OrgSlugForm from "@/components/admin/OrgSlugForm"
import OrgTimeZoneForm from "@/components/admin/OrgTimeZoneForm"
import { APP_TIME_ZONE, orgTimeZone, timeZoneChoices } from "@/lib/time-zone"
import OrgCharterForm from "@/components/admin/OrgCharterForm"
import OrgRosterDefaultForm from "@/components/admin/OrgRosterDefaultForm"
import OrgHourRateForm from "@/components/admin/OrgHourRateForm"
import { hourRateLabel, hourRateOf } from "@/lib/volunteer-hour-value"
import { charterStatus } from "@/lib/volunteer-charter"
import { hasLevel } from "@/lib/permissions"
import HelpLink from "@/components/admin/HelpLink"
import { siteDomain } from "@/lib/site"
import { spaceBaseDomain } from "@/lib/space-address"
import { configuredAppUrl } from "@/lib/urls"
import { canInviteAdmins } from "@/lib/org-approval"
import OrgBetaForm from "@/components/admin/OrgBetaForm"
import { canAdoptBeta, readOpenBetaCapabilities } from "@/lib/beta-access"
import { mcpGloballyEnabled } from "@/lib/mcp-oauth-store"
import { mcpAssistantsLinkVisible } from "@/lib/mcp-oauth"
import OrgSectorsDefaultForm from "@/components/admin/OrgSectorsDefaultForm"
import OrgLanguageForm from "@/components/admin/OrgLanguageForm"
import { LANGUAGE_NAMES } from "@/i18n/language-choice"
import { offeredLanguages } from "@/i18n/offered-languages"
import { DEFAULT_LOCALE } from "@/i18n/locales"
import OrgShiftSwapsDefaultForm from "@/components/admin/OrgShiftSwapsDefaultForm"
import OrgWorkloadDefaultForm from "@/components/admin/OrgWorkloadDefaultForm"
import { parseWorkloadDefault } from "@/lib/workload-policy-data"
import { betaCardVisible, betaReadOnlyValue, type BetaParticipation } from "@/lib/beta-capabilities"
import { contactEmail } from "@/lib/site"
import { ORG_ACCOUNT_ROLE_WHERE } from "@/lib/permissions"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"

export default async function AdminsSettingsPage() {
  const t = await getTranslations("orgSettings")
  const tActions = await getTranslations("eventActions")
  const tShared = await getTranslations("organiserCommon")
  const features = await getTranslations("betaFeatures")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const { db, organizationId, session } = ctx

  // Domain the org slug is a subdomain of (e.g. "benevol.app" for "cdp.benevol.app"), from the
  // configured address, not the request host (a proxy or a capture stack has its own host).
  // Computed here so the server and the client render the same address.
  const baseDomain = spaceBaseDomain(configuredAppUrl(), (await headers()).get("host"), siteDomain())

  const [admins, org, slugHistory, publishedEventCount, openBeta] = await Promise.all([
    // The team's accounts, as before. Front-desk accounts (#1142) are not listed here.
    db.adminUser.findMany({
      where: { organizationId, ...ORG_ACCOUNT_ROLE_WHERE },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        setupTokenExpiresAt: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    db.organization.findUnique({ where: { id: organizationId }, select: { name: true, slug: true, outboundEmailApprovedAt: true, volunteerCharter: true, hasOrgInsurance: true, volunteerConventionEnabled: true, shiftRosterDefault: true, registrantWord: true, eventKindDefault: true, sectorsDefault: true, shiftSwapsDefault: true, defaultLanguage: true, workloadPolicyDefault: true, publicTitle: true, timeZone: true, volunteerHourRateCents: true, volunteerHourRateCurrency: true, volunteerHourRateSetAt: true, betaOptInAt: true, betaOptInById: true, mcpEnabled: true, logo: ORG_LOGO_SELECT } }),
    db.orgSlugHistory.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      select: { slug: true, createdAt: true },
    }),
    db.event.count({ where: { organizationId, publicStatus: "published" } }),
    readOpenBetaCapabilities(),
  ])

  const currentEmail = session.user?.email ?? ""
  // Organisers see these settings but can't change them (#469); the routes refuse it too.
  const isOwner = hasLevel(session.user?.role, "owner")
  const logo = org ? orgLogoOf(organizationId, org.logo) : null
  const hourRate = hourRateOf(org)
  // Beta access (#1168): nothing new on this page unless something is open or the org takes part.
  const betaOptInById = org?.betaOptInById
  const betaAuthor = betaOptInById ? admins.find((a) => a.id === betaOptInById) : undefined
  const beta: BetaParticipation = {
    optedIn: !!org?.betaOptInAt,
    optedInAt: org?.betaOptInAt?.toISOString() ?? null,
    optedInByName: betaAuthor?.name ?? null,
  }
  const showBeta = !!org && betaCardVisible(openBeta, beta.optedIn)
  // AI assistants (#1742, beta « aiAssistants »): linked for an organisation that has them on or may adopt them.
  const showAssistants = !!org && mcpAssistantsLinkVisible(org.mcpEnabled, await canAdoptBeta(organizationId, "aiAssistants"), await mcpGloballyEnabled())
  const zone = org ? orgTimeZone(org) : APP_TIME_ZONE
  // Sectors for new events (#1147): while the organisation can adopt them, or while the default is on.
  const sectorsAvailable = !!org && await canAdoptBeta(organizationId, "sectors")
  const showSectorsDefault = !!org && (sectorsAvailable || org.sectorsDefault)
  // Shift swaps for new events (#1174, beta): while the organisation can adopt them (on by default).
  const showSwapsDefault = !!org && await canAdoptBeta(organizationId, "shiftSwaps")
  // The language its pages open in (#1981), once there is a choice.
  const languages = [DEFAULT_LOCALE, ...offeredLanguages({ id: organizationId })]
  const showLanguages = languages.length > 1
  // Breaks and workload protection for new events (#1171, beta): while it can be adopted, or while a default is stored.
  const workloadDefault = parseWorkloadDefault(org?.workloadPolicyDefault)
  const showWorkloadDefault = !!org && (await canAdoptBeta(organizationId, "workloadProtection") || workloadDefault !== null)

  return (
    <ViewTexts views={["charter", "eventConfirmations", "orgSettings", "team", "workloadProtection"]}>
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <Link href="/admin/events" className="text-sm text-blue-600">{t("backToEvents")}</Link>
          <h1 className="text-xl font-bold text-gray-900 mt-1">{t("title")}</h1>
          {org && <p className="text-sm text-gray-500">{org.name}</p>}
          <HelpLink route="/admin/settings/admins" />
        </div>
        <div className="flex items-center gap-4">
          <Link href="/admin/settings/notifications" className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("links.emails")}
          </Link>
          <Link href="/admin/settings/message-templates" className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("links.templates")}
          </Link>
          <Link href="/admin/settings/activity" className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("links.activity")}
          </Link>
          {showAssistants && (
            <Link href="/admin/settings/assistants" className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
              {t("links.assistants")}
            </Link>
          )}
        </div>
      </div>

      {org && !isOwner && (
        <section aria-labelledby="org-readonly-heading" className="bg-white rounded-2xl border border-gray-200 p-4 space-y-2">
          <h2 id="org-readonly-heading" className="text-sm font-semibold text-gray-800">{t("readOnly.title")}</h2>
          <p className="text-sm text-gray-700">{t("readOnly.text")}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-gray-600">{t("name.label")}</dt><dd className="text-gray-900">{org.name}</dd>
            <dt className="text-gray-600">{t("readOnly.logo")}</dt><dd className="text-gray-900">{logo ? t("readOnly.logoSet") : t("readOnly.none")}</dd>
            <dt className="text-gray-600">{t("readOnly.publicTitle")}</dt><dd className="text-gray-900">{org.publicTitle || t("readOnly.none")}</dd>
            <dt className="text-gray-600">{t("readOnly.address")}</dt><dd className="text-gray-900 break-all">{org.slug}.{baseDomain}</dd>
            <dt className="text-gray-600">{t("timeZone.title")}</dt><dd className="text-gray-900">{org.timeZone || APP_TIME_ZONE}</dd>
            <dt className="text-gray-600">{t("readOnly.charter")}</dt><dd className="text-gray-900">{t(`readOnly.charterStatus.${charterStatus(org.volunteerCharter, org.volunteerConventionEnabled)}`)}</dd>
            <dt className="text-gray-600">{t("readOnly.word")}</dt><dd className="text-gray-900">{t("readOnly.wordValue", { word: registrantWordOf(org.registrantWord) })}</dd>
            <dt className="text-gray-600">{t("kind.title")}</dt><dd className="text-gray-900">{tActions(`kind.choices.${eventKindOf(org.eventKindDefault)}.label`)}</dd>
            <dt className="text-gray-600">{t("readOnly.roster")}</dt><dd className="text-gray-900">{org.shiftRosterDefault ? t("readOnly.on") : t("readOnly.off")}</dd>
            <dt className="text-gray-600">{t("readOnly.rate")}</dt><dd className="text-gray-900">{hourRate ? hourRateLabel(tShared, hourRate) : t("readOnly.none")}</dd>
            {showLanguages && <><dt className="text-gray-600">{t("language.label")}</dt><dd className="text-gray-900">{LANGUAGE_NAMES[org.defaultLanguage ?? DEFAULT_LOCALE]}</dd></>}
            {showSwapsDefault && <><dt className="text-gray-600">{t("readOnly.swaps")}</dt><dd className="text-gray-900">{org.shiftSwapsDefault ? t("readOnly.on") : t("readOnly.off")}</dd></>}
            {showWorkloadDefault && <><dt className="text-gray-600">{t("readOnly.workload")}</dt><dd className="text-gray-900">{workloadDefault ? (workloadDefault.enabled ? t("readOnly.workloadOn") : t("readOnly.workloadOff")) : t("readOnly.noWorkload")}</dd></>}
            {showSectorsDefault && <><dt className="text-gray-600">{t("readOnly.sectors")}</dt><dd className="text-gray-900">{org.sectorsDefault ? t("readOnly.on") : t("readOnly.off")}</dd></>}
            {showBeta && <><dt className="text-gray-600">{t("readOnly.beta")}</dt><dd className="text-gray-900">{betaReadOnlyValue(t, beta, zone)}</dd></>}
          </dl>
        </section>
      )}

      {org && isOwner && <OrgNameForm initialName={org.name} />}

      {org && isOwner && <OrgLogoForm initialLogo={logo} organizationName={org.name} />}

      {org && isOwner && <OrgPublicTitleForm initialTitle={org.publicTitle ?? ""} defaultTitle={orgHomeTitle(registrantWordOf(org.registrantWord), org.eventKindDefault)} />}

      {org && isOwner && (
        <OrgSlugForm
          initialSlug={org.slug}
          initialHistory={slugHistory.map((e) => ({ slug: e.slug, createdAt: e.createdAt.toISOString() }))}
          initialHasPublishedEvents={publishedEventCount > 0}
          baseDomain={baseDomain}
        />
      )}

      {org && isOwner && (
        <OrgTimeZoneForm
          initialTimeZone={org.timeZone ?? ""}
          defaultTimeZone={APP_TIME_ZONE}
          choices={timeZoneChoices(org.timeZone)}
        />
      )}

      {org && isOwner && (
        <OrgCharterForm
          initialCharter={org.volunteerCharter ?? null}
          initialHasOrgInsurance={org.hasOrgInsurance}
          initialVolunteerConventionEnabled={org.volunteerConventionEnabled}
        />
      )}

      {org && isOwner && <OrgRegistrantWordForm initialValue={registrantWordOf(org.registrantWord)} />}

      {org && isOwner && <OrgEventKindDefaultForm initialValue={eventKindOf(org.eventKindDefault)} />}

      {org && isOwner && <OrgRosterDefaultForm initialValue={org.shiftRosterDefault} />}

      {org && isOwner && (
        <OrgHourRateForm
          initial={{ cents: hourRate?.cents ?? null, currency: hourRate?.currency ?? "", setAt: hourRate?.setAt?.toISOString() ?? null }}
          timeZone={orgTimeZone(org)}
        />
      )}

      {org && isOwner && showLanguages && <OrgLanguageForm initial={org.defaultLanguage ?? DEFAULT_LOCALE} offered={languages} />}
      {org && isOwner && showSwapsDefault && <OrgShiftSwapsDefaultForm initialValue={org.shiftSwapsDefault} />}
      {org && isOwner && showWorkloadDefault && <OrgWorkloadDefaultForm initial={workloadDefault} />}
      {org && isOwner && showSectorsDefault && <OrgSectorsDefaultForm initialValue={org.sectorsDefault} available={sectorsAvailable} />}

      {org && isOwner && showBeta && (
        <OrgBetaForm
          initial={beta}
          capabilities={openBeta.map((id) => ({ id, label: features(`${id}.label`), description: features(`${id}.description`) }))}
          timeZone={zone}
          contact={contactEmail()}
        />
      )}

      <AdminsManager
        initialAdmins={admins.map((a) => ({
          id: a.id,
          name: a.name,
          email: a.email,
          role: a.role,
          isActive: a.isActive,
          createdAt: a.createdAt.toISOString(),
          pending: !a.isActive && a.setupTokenExpiresAt != null,
        }))}
        currentEmail={currentEmail}
        canManage={isOwner}
        canInvite={!!org && canInviteAdmins(org)}
      />
    </div>
    </ViewTexts>
  )
}
