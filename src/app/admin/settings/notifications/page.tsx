// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import { getTranslations } from "next-intl/server"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { getOrgContext } from "@/lib/auth-guard"
import { loadOutbox, OUTBOX_PAGE_LIMIT } from "@/lib/outbox-data"
import { MAX_ATTEMPTS } from "@/lib/notifications/types"
import { kindLabel, outboxErrorText, outboxHeadline, type OutboxRowView, type OutboxState } from "@/lib/outbox-view"
import { orgTimeZone } from "@/lib/time-zone"
import OutboxRetryButton from "@/components/admin/OutboxRetryButton"
import NotificationSettingsForm from "@/components/admin/NotificationSettingsForm"
import { hasLevel } from "@/lib/permissions"
import { parseNotificationSettings } from "@/lib/notification-settings"
// Reads the Organization row for its time zone, not a tenant-scoped model.
// eslint-disable-next-line no-restricted-imports
import { prisma } from "@/lib/prisma"
import HelpLink from "@/components/admin/HelpLink"
import FocusTargetHeading from "@/components/admin/event-nav/FocusTargetHeading"
import { sendBatchKindLabel } from "@/lib/send-batches"
import { loadSendBatches } from "@/lib/send-batches-data"
import ViewTexts from "@/i18n/ViewTexts"

export const dynamic = "force-dynamic"
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("emailSettings"))("title") }
}

const linkClass =
  "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

const STATE_STYLE: Record<OutboxState, string> = {
  pending: "bg-gray-100 text-gray-800",
  retrying: "bg-amber-100 text-amber-900",
  sent: "bg-green-100 text-green-900",
  failed: "bg-red-100 text-red-900",
  cancelled: "bg-gray-100 text-gray-800",
}

/** Emails of the organization (#382): pending, retrying, sent, failed, with the reason and a « Renvoyer ». */
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ envoi?: string | string[] }> }) {
  const t = await getTranslations("emailSettings")
  const tLog = await getTranslations("emailLog")
  const ctx = await getOrgContext()
  if (!ctx) redirect("/admin/login")
  // `?envoi=<id>`: only the emails of one batch (#1101) of this organisation; any other id is ignored.
  const { envoi } = await searchParams
  const askedBatch = typeof envoi === "string" && envoi.length > 0 && envoi.length <= 64 ? envoi : null
  const [batch] = askedBatch ? await loadSendBatches(ctx.organizationId, { ids: [askedBatch], limit: 1 }) : []
  const [{ rows, counts, truncated }, org] = await Promise.all([
    loadOutbox(ctx.organizationId, OUTBOX_PAGE_LIMIT, batch ? { sendBatchId: batch.id } : {}),
    prisma.organization.findUnique({ where: { id: ctx.organizationId }, select: { timeZone: true, replyToEmail: true, notificationSettings: true } }),
  ])
  const tz = orgTimeZone(org)
  const when = (d: Date) => dateText(d, currentLocale(), { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
  const ofBatch = batch && {
    kind: sendBatchKindLabel(await getTranslations("sendBatches"), batch.kind),
    date: dateText(batch.createdAt, currentLocale(), { timeZone: tz, day: "numeric", month: "long" }),
    time: dateText(batch.createdAt, currentLocale(), { timeZone: tz, hour: "2-digit", minute: "2-digit" }),
    event: batch.eventTitle,
  }
  const order: OutboxState[] = ["failed", "retrying", "pending", "sent"]

  return (
    <ViewTexts views={["emailSettings"]}>
    <div className="space-y-6">
      <div>
        <Link href="/admin/settings/admins" className={`text-sm ${linkClass}`}><span aria-hidden="true">← </span>{t("settings")}</Link>
        <h1 id="page-heading" tabIndex={-1} className="text-2xl font-bold text-gray-900 mt-1 focus:outline-none">{t("title")}</h1>
        <HelpLink route="/admin/settings/notifications" />
      </div>

      {hasLevel(ctx.session.user?.role, "owner") ? (
        <NotificationSettingsForm
          initialSettings={parseNotificationSettings(org?.notificationSettings)}
          initialReplyTo={org?.replyToEmail ?? null}
          adminEmail={ctx.session.user?.email ?? null}
        />
      ) : (
        // Organisers see the deliveries below, not the email settings (#469).
        <section aria-labelledby="email-settings-ro" className="bg-white rounded-2xl border border-gray-200 p-4 space-y-2">
          <h2 id="email-settings-ro" className="text-base font-semibold text-gray-900">{t("form.title")}</h2>
          <p className="text-sm text-gray-700">{t("readOnly")}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
            <dt className="text-gray-600">{t("replyTo.label")}</dt>
            <dd className="text-gray-900 break-all">{org?.replyToEmail ?? t("replyTo.platform")}</dd>
          </dl>
        </section>
      )}

      <div>
        {/* Reached from an « envoi groupé » (#1101): the list, not the settings above, takes the focus. */}
        <FocusTargetHeading id="emails-envoyes" className="text-base font-semibold text-gray-900">{t("sent.title")}</FocusTargetHeading>
        {ofBatch && (
          <p className="text-sm text-gray-900 mt-1">
            {t.rich("sent.ofBatch", { ...ofBatch, link: (chunks) => <Link href="/admin/settings/notifications" className={linkClass}>{chunks}</Link> })}
          </p>
        )}
        {askedBatch && !batch && (
          <p className="text-sm text-gray-900 mt-1">{t("sent.unknownBatch")}</p>
        )}
        <p className="text-sm text-gray-700 mt-1">{outboxHeadline(tLog, counts)}</p>
        <p className="text-sm text-gray-600 mt-1">
          {t("sent.kept")}
          {truncated && t("sent.truncated", { count: OUTBOX_PAGE_LIMIT })}
        </p>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {order.map((s) => (
          <div key={s} className="bg-white border border-gray-200 rounded-xl px-4 py-3">
            <dt className="text-xs text-gray-600">{tLog(`states.${s}`)}</dt>
            <dd className="text-xl font-semibold text-gray-900 tabular-nums">{counts[s]}</dd>
          </div>
        ))}
      </dl>

      {rows.length === 0 ? (
        <p className="text-sm text-gray-600">{batch ? t("sent.noneInBatch") : t("sent.none")}</p>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby="outbox-caption" className="bg-white border border-gray-200 rounded-xl overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <table className="w-full text-sm">
            <caption id="outbox-caption" className="sr-only">{ofBatch ? t("sent.captionOfBatch", ofBatch) : t("sent.caption")}</caption>
            <thead className="text-left text-xs text-gray-600 border-b border-gray-200">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">{t("sent.date")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t("sent.email")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t("sent.recipient")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t("sent.state")}</th>
                <th scope="col" className="px-4 py-2 font-medium">{t("sent.detail")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => <Row key={r.id} r={r} when={when} />)}
            </tbody>
          </table>
        </div>
      )}
    </div>
    </ViewTexts>
  )
}

function Row({ r, when }: { r: OutboxRowView; when: (d: Date) => string }) {
  const t = useTranslations("emailSettings")
  const tLog = useTranslations("emailLog")
  return (
    <tr>
      <td className="px-4 py-2 whitespace-nowrap text-gray-700 tabular-nums align-top">{when(r.createdAt)}</td>
      <td className="px-4 py-2 text-gray-900 align-top">{kindLabel(tLog, r.kind)}</td>
      <td className="px-4 py-2 text-gray-800 align-top break-all">{r.recipient}</td>
      <td className="px-4 py-2 align-top">
        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATE_STYLE[r.state]}`}>{tLog(`states.${r.state}`)}</span>
        {r.attempt !== null && <span className="block text-xs text-gray-600 mt-0.5">{tLog("attempt", { number: String(r.attempt), max: String(MAX_ATTEMPTS) })}</span>}
      </td>
      <td className="px-4 py-2 text-gray-700 align-top">
        {r.state === "sent" && r.sentAt && <span className="block">{t("sent.sentAt", { time: when(r.sentAt) })}</span>}
        {r.nextAttemptAt && <span className="block">{t("sent.nextAttempt", { time: when(r.nextAttemptAt) })}</span>}
        {r.error && (r.errorIsCancellation
          ? <span className="block text-xs text-gray-700 mt-0.5 break-words">{outboxErrorText(tLog, r.error)}</span>
          : <span className="block text-xs text-red-800 mt-0.5 break-words">{t("sent.error", { error: outboxErrorText(tLog, r.error) })}</span>)}
        <span className="block mt-1"><OutboxRetryButton id={r.id} recipient={r.recipient} canRetry={r.canRetry} /></span>
      </td>
    </tr>
  )
}
