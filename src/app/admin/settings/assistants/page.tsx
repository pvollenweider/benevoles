// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import McpAssistantsPanel, { type AssistantGrantView } from "@/components/admin/McpAssistantsPanel"
import { getOrgContext } from "@/lib/auth-guard"
import { canAdoptBeta, readOpenBetaCapabilities } from "@/lib/beta-access"
import { mcpScopeLabel } from "@/lib/mcp-scope-label"
import { mcpSwitchOffer } from "@/lib/mcp-oauth"
import { listMcpGrants, mcpGloballyEnabled } from "@/lib/mcp-oauth-store"
import { hasLevel } from "@/lib/permissions"
// Reads the Organization row for its switch and time zone, not a tenant-scoped model.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import { contactEmail } from "@/lib/site"
import { orgTimeZone } from "@/lib/time-zone"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("assistants"))("title") }
}

const linkClass = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/** The organisation's AI assistants (#1742, lot 2): the owner's switch and the assistants connected. */
export default async function AssistantsSettingsPage() {
  const t = await getTranslations("assistants")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")

  const header = (
    <div>
      <Link href="/admin/settings/admins" className={`text-sm ${linkClass}`}><span aria-hidden="true">← </span>{t("settings")}</Link>
      <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 mt-1 focus:outline-none">{t("title")}</h1>
    </div>
  )
  // A super admin acting in an organisation cannot authorise an assistant (the consent refuses it):
  // say so here instead of sending them away without a word.
  if (ctx.session.user?.role === "super_admin") {
    return (
      <div className="space-y-6 max-w-2xl">
        {header}
        <p className="text-sm text-gray-700">
          {t("superAdmin")}
        </p>
      </div>
    )
  }
  if (!(await mcpGloballyEnabled())) {
    return <div className="space-y-6 max-w-2xl">{header}<p className="text-sm text-gray-700">{t("unavailable")}</p></div>
  }

  const [org, grants, openBeta, canAdopt] = await Promise.all([
    prisma.organization.findUnique({ where: { id: ctx.organizationId }, select: { mcpEnabled: true, mcpPersonalDataAllowed: true, timeZone: true } }),
    listMcpGrants(ctx.organizationId),
    readOpenBetaCapabilities(),
    canAdoptBeta(ctx.organizationId, "aiAssistants"),
  ])
  // A beta capability (« aiAssistants »): the switch while it can be adopted or is already on.
  const offer = mcpSwitchOffer(Boolean(org?.mcpEnabled), canAdopt, openBeta.includes("aiAssistants"))
  const tz = orgTimeZone(org)
  const day = (d: Date) => dateText(d, currentLocale(), { timeZone: tz, day: "numeric", month: "long", year: "numeric" })
  const views: AssistantGrantView[] = grants.map((g) => ({
    id: g.id,
    clientName: g.clientName,
    clientHost: (() => { try { return new URL(g.clientId).hostname } catch { return g.clientId } })(),
    rights: g.scopes.map(mcpScopeLabel),
    grantedBy: g.adminUserName,
    mine: false,
    createdLabel: day(g.createdAt),
    lastUsedLabel: g.lastUsedAt ? day(g.lastUsedAt) : null,
  }))
  const own = new Set((await prisma.mcpGrant.findMany({ where: { organizationId: ctx.organizationId, adminUserId: ctx.session.user?.id ?? "" }, select: { id: true } })).map((g) => g.id))
  for (const v of views) v.mine = own.has(v.id)

  return (
    <ViewTexts views={["assistants"]}>
    <div className="space-y-6 max-w-2xl">
      {header}
      <p className="text-sm text-gray-700">
        {t("intro")}
      </p>
      <McpAssistantsPanel enabled={Boolean(org?.mcpEnabled)} personalData={Boolean(org?.mcpPersonalDataAllowed)} isOwner={hasLevel(ctx.session.user?.role, "owner")} grants={views} offer={offer} contact={contactEmail()} />
    </div>
    </ViewTexts>
  )
}
