// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { dateText } from "@/lib/dates"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import { prisma } from "@/lib/prisma"
import BetaCapabilitiesForm from "@/components/super-admin/BetaCapabilitiesForm"
import LanguagePublicationSwitch from "@/components/super-admin/LanguagePublicationSwitch"
import { OFFERED_LANGUAGES } from "@/i18n/locales"
import { readPublishedLanguages } from "@/lib/language-publication"
import { readOpenBetaCapabilities } from "@/lib/beta-access"
import { BETA_CAPABILITIES, OPENABLE_CAPABILITY_IDS } from "@/lib/beta-capabilities"
import { APP_TIME_ZONE } from "@/lib/time-zone"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("operatorBeta"))("title") }
}

/** Beta access (#1168), operator level: what is open for trial, and which organisations take part. */
export default async function BetaPage() {
  const t = await getTranslations("operatorBeta")
  const features = await getTranslations("betaFeatures")
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (session.user.role !== "super_admin") redirect("/admin/login")
  const [open, orgs, published] = await Promise.all([
    readOpenBetaCapabilities(),
    prisma.organization.findMany({
      where: { betaOptInAt: { not: null } },
      orderBy: { betaOptInAt: "asc" },
      select: { id: true, name: true, slug: true, betaOptInAt: true },
    }),
    readPublishedLanguages(),
  ])
  const capabilities = OPENABLE_CAPABILITY_IDS.map((id) => ({ id, label: features(`${id}.label`), description: features(`${id}.description`), shipped: BETA_CAPABILITIES[id].shipped }))
  const since = (d: Date) => dateText(d, "fr", { timeZone: APP_TIME_ZONE, day: "numeric", month: "long", year: "numeric" })

  return (
    <div className="space-y-6">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <p className="text-sm text-gray-700 mt-1">
          {t("intro")}
        </p>
      </div>
      <ViewTexts views={["operatorBeta"]}>
        <div className="space-y-6">
          <BetaCapabilitiesForm capabilities={capabilities} initialOpen={open} />
          {OFFERED_LANGUAGES.map((language) => <LanguagePublicationSwitch key={language} language={language} initial={published.includes(language)} />)}
        </div>
      </ViewTexts>
      <section aria-labelledby="beta-orgs-title" className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
        <h2 id="beta-orgs-title" className="text-base font-semibold text-gray-900">{t("orgs.title")}</h2>
        {orgs.length === 0 ? (
          <p className="text-sm text-gray-700">{t("orgs.none")}</p>
        ) : (
          <ul className="text-sm text-gray-800 space-y-1">
            {orgs.map((o) => (
              <li key={o.id}>{o.betaOptInAt ? t("orgs.since", { name: o.name, slug: o.slug, date: since(o.betaOptInAt) }) : t("orgs.one", { name: o.name, slug: o.slug })}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
