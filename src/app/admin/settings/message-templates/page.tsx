// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { getOrgContext } from "@/lib/auth-guard"
import MessageTemplatesManager from "@/components/admin/messages/MessageTemplatesManager"
import HelpLink from "@/components/admin/HelpLink"
import { renderLibraryPreviews } from "@/lib/message-template-preview"
import { orgBaseUrl } from "@/lib/urls"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("messageTemplates"))("title") }
}

/** The organisation's reusable targeted-message templates (#482). */
export default async function MessageTemplatesPage() {
  const t = await getTranslations("messageTemplates")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  const templates = await ctx.db.messageTemplate.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, category: true, subject: true, body: true },
  })
  const organization = await ctx.db.organization.findUnique({ where: { id: ctx.organizationId }, select: { name: true, slug: true } })
  return (
    <ViewTexts views={["messageTemplates", "messageVariables"]}>
    <div className="space-y-6 max-w-2xl">
      <div>
        <Link href="/admin/settings/admins" className="text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <span aria-hidden="true">← </span>{t("settings")}
        </Link>
        <h1 className="text-2xl font-bold text-gray-900 mt-1">{t("title")}</h1>
        <HelpLink route="/admin/settings/message-templates" />
        <p className="text-sm text-gray-700 mt-1">
          {t("intro")}
        </p>
      </div>
      <MessageTemplatesManager initialTemplates={templates} libraryPreviews={renderLibraryPreviews(organization?.name ?? t("yourOrganisation"), organization ? orgBaseUrl(organization.slug) : undefined)} />
    </div>
    </ViewTexts>
  )
}
