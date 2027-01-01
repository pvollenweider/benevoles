// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Metadata } from "next"
import { useTranslations } from "next-intl"
import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"
import Link from "next/link"
import { requestSession } from "@/lib/request-session"
import McpConsentForm from "@/components/admin/McpConsentForm"
import { FRONT_DESK_HOME } from "@/lib/front-desk-pages"
import { checkAuthorizeRequest, single, type AuthorizeParams } from "@/lib/mcp-authorize"
import { clientPublisher } from "@/lib/mcp-client-metadata"
import { siteName } from "@/lib/site"
import { mcpEndpoints } from "@/lib/mcp-http"
import { mcpScopeLabel } from "@/lib/mcp-scope-label"
import { consentScopes, keptScopes, scopesAllowedByOrganisation } from "@/lib/mcp-oauth"
import { mcpGloballyEnabled } from "@/lib/mcp-oauth-store"
import { hasLevel, isFrontDeskRole, isOwnerRole } from "@/lib/permissions"
// Reads the Organization row of the session (not a tenant-scoped model).
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("assistantConsent"))("title"), robots: { index: false } }
}

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

const KEYS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "scope", "state", "resource"] as const

function Frame({ children }: { children: React.ReactNode }) {
  const t = useTranslations("assistantConsent")
  return (
    <div className="max-w-xl space-y-5">
      <h1 id="page-heading" tabIndex={-1} className="text-xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
      {children}
    </div>
  )
}

function Problem({ message, settingsLink = false }: { message: string; settingsLink?: boolean }) {
  const t = useTranslations("assistantConsent")
  return (
    <Frame>
      <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
        <p className="text-sm text-gray-800">{message}</p>
        {settingsLink && <p className="text-sm"><Link href="/admin/settings/assistants" className={linkClass}>{t("settings")}</Link></p>}
        <p className="text-sm text-gray-600">{t("canClose")}</p>
      </div>
    </Frame>
  )
}

/**
 * The authorisation endpoint of the organiser MCP connector (#1742, lot 2): an organiser, signed in
 * (the proxy sends anyone else to the login page and back here), sees which assistant asks, for
 * which organisation, and what it would be allowed to do, then allows or refuses.
 */
export default async function AuthorizeAssistantPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const t = await getTranslations("assistantConsent")
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (isFrontDeskRole(session.user.role)) redirect(FRONT_DESK_HOME)
  if (session.user.role === "super_admin" || !hasLevel(session.user.role, "organizer") || !session.user.organizationId) {
    return <Problem message={t("organisersOnly")} />
  }
  if (!(await mcpGloballyEnabled())) return <Problem message={t("unavailable")} />

  const org = await prisma.organization.findUnique({ where: { id: session.user.organizationId }, select: { name: true, active: true, mcpEnabled: true, mcpPersonalDataAllowed: true } })
  if (!org?.active) return <Problem message={t("inactive")} />
  if (!org.mcpEnabled) {
    return isOwnerRole(session.user.role)
      ? <Problem message={t("offOwner")} settingsLink />
      : <Problem message={t("off")} />
  }

  const raw = await searchParams
  const params: AuthorizeParams = {}
  for (const key of KEYS) {
    const value = single(raw[key])
    if (value !== undefined) params[key] = value
  }
  const e = mcpEndpoints()
  const check = await checkAuthorizeRequest(params, e.resource, e.issuer)
  if (check.kind === "show-error") return <Problem message={check.message} />
  // RFC 9700 §4.11.2: an error is never an automatic redirect to an address a third party chose.
  // It is shown here, with a link back that the organiser follows only if they want to.
  if (check.kind === "redirect") {
    const back = new URL(check.to)
    return (
      <Frame>
        <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
          <p className="text-sm text-gray-800">{t("refused")}</p>
          <p className="text-sm"><a href={back.toString()} className={linkClass}>{t("goBack", { host: back.host })}</a></p>
          <p className="text-sm text-gray-600">{t("canAlsoClose")}</p>
        </div>
      </Frame>
    )
  }

  const requested = scopesAllowedByOrganisation(check.scopes, org.mcpPersonalDataAllowed)
  const withheld = check.scopes.length - requested.length
  // What this organiser already gave this assistant stays: the client asks only for what it needs now.
  const earlier = session.user.id ? await prisma.mcpGrant.findUnique({ where: { adminUserId_clientId: { adminUserId: session.user.id, clientId: check.client.clientId } }, select: { scopes: true } }) : null
  const kept = scopesAllowedByOrganisation(keptScopes(check.scopes, earlier?.scopes ?? []), org.mcpPersonalDataAllowed)
  const scopes = consentScopes(requested, kept, kept)
  if (scopes.length === 0) {
    return <Problem message={t("onlyPersonal")} />
  }
  const clientHost = clientPublisher(check.client.clientId)
  const returnHost = new URL(check.redirectUri).host

  return (
    <ViewTexts views={["assistantConsent"]}>
    <Frame>
      <section aria-labelledby="consent-heading" className="rounded-2xl border border-gray-200 bg-white p-6 space-y-5">
        <div className="space-y-1">
          <h2 id="consent-heading" className="text-base font-semibold text-gray-900">{t("asks", { client: check.client.clientName, organisation: org.name })}</h2>
          <p className="text-sm text-gray-600">
            {clientHost
              ? <>{t.rich("publishedBy", { host: clientHost, strong: (chunks) => <strong className="font-semibold text-gray-900">{chunks}</strong> })}</>
              : <>{t("registeredBy", { site: siteName() })}</>}{" "}
            {t("actsAs", { name: session.user.name ?? "" })}
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-gray-900">{t("canDo")}</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-gray-800">
            {scopes.map((s) => <li key={s}>{mcpScopeLabel(s)}{kept.includes(s) && <span className="text-gray-600"> {t("already")}</span>}</li>)}
          </ul>
          {kept.length > 0 && (
            <p className="mt-2 text-sm text-gray-600">{t("alreadyText")}</p>
          )}
          {withheld > 0 && (
            <p className="mt-2 text-sm text-gray-600">{t("withheld")}</p>
          )}
          <p className="mt-2 text-sm text-gray-600">{t("cannot")}</p>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t("provider")}
        </div>

        <p className="text-sm text-gray-600">
          {t.rich("after", { host: returnHost, strong: (chunks) => <strong className="font-semibold text-gray-900">{chunks}</strong>, link: (chunks) => <Link href="/admin/settings/assistants" className={linkClass}>{chunks}</Link> })}
        </p>

        <McpConsentForm params={params} kept={kept} clientName={check.client.clientName} returnHost={returnHost} />
      </section>
    </Frame>
    </ViewTexts>
  )
}
