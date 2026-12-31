import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"
import Link from "next/link"
import { getOrgContext } from "@/lib/auth-guard"
import ActivityLog from "@/components/admin/ActivityLog"
import HelpLink from "@/components/admin/HelpLink"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"

export default async function ActivityPage() {
  const t = await getTranslations("activityLog")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")

  return (
    <ViewTexts views={["activityLog", "sendBatches"]}>
    <div className="space-y-6">
      <div>
        <Link href="/admin/settings/admins" className="text-sm text-blue-600">{t("settings")}</Link>
        <h1 className="text-xl font-bold text-gray-900 mt-1">{t("title")}</h1>
        <HelpLink route="/admin/settings/activity" />
        <a href="/api/admin/settings/activity/export" download className="inline-block mt-2 text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          {t.rich("export", { span: (chunks) => <span className="sr-only">{chunks}</span> })}
        </a>
        <p className="text-sm text-gray-500">
          {t("intro")}
        </p>
      </div>

      <ActivityLog />
    </div>
    </ViewTexts>
  )
}
