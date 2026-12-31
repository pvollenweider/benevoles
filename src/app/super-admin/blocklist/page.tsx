// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import { prisma } from "@/lib/prisma"
import BlocklistManager from "@/components/super-admin/BlocklistManager"
import SignupSwitch from "@/components/super-admin/SignupSwitch"
import AutoApprovalSettings from "@/components/super-admin/AutoApprovalSettings"
import { readSignupSwitch } from "@/lib/signup-switch"
import { readAutoApprovalView } from "@/lib/auto-approval-server"
import { isHostedService } from "@/lib/site"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("operatorSignup"))("title") }
}

/** The self-service sign-up's controls (#810): the « Inscriptions fermées » switch and the block list. */
export default async function BlocklistPage() {
  const t = await getTranslations("operatorSignup")
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (session.user.role !== "super_admin") redirect("/admin/login")
  const signupState = await readSignupSwitch()
  // The automatic validation (#1371) belongs to the hosted service: a self-hosted instance does
  // not see the section, and its routes answer 403.
  const autoApproval = isHostedService() ? await readAutoApprovalView() : null
  const blocks = await prisma.signupBlock.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, kind: true, label: true, reason: true, expiresAt: true, createdAt: true },
  })
  return (
    <ViewTexts views={["operatorSignup"]}>
    <div className="space-y-6">
      <div>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">{t("title")}</h1>
        <p className="text-sm text-gray-700 mt-1">
          {t("intro")}
        </p>
      </div>
      {autoApproval ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <SignupSwitch initial={signupState} />
          <AutoApprovalSettings initial={autoApproval} />
        </div>
      ) : (
        <SignupSwitch initial={signupState} />
      )}
      <BlocklistManager initialBlocks={blocks.map((b) => ({ ...b, expiresAt: b.expiresAt?.toISOString() ?? null, createdAt: b.createdAt.toISOString() }))} />
    </div>
    </ViewTexts>
  )
}
