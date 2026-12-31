import { redirect } from "next/navigation"
import { requestSession } from "@/lib/request-session"
import NewOrgForm from "@/components/super-admin/NewOrgForm"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"

export default async function NewOrgPage() {
  const session = await requestSession()
  if (!session?.user) redirect("/admin/login")
  if (session.user.role !== "super_admin") redirect("/admin/login")

  return <ViewTexts views={["operatorNewOrg"]}><NewOrgForm /></ViewTexts>
}
