// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import FocusTargetHeading from "@/components/admin/event-nav/FocusTargetHeading"
import { SEND_BATCH_LIST_LIMIT, type SendBatchView } from "@/lib/send-batches-data"
import { batchDeliveryLabel, heldSentence, recipientsText, sendBatchKindLabel, SEND_BATCHES_ANCHOR } from "@/lib/send-batches"

const LINK = "font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

// The year only when it isn't this one (batches are kept three years).
const when = (d: Date, timeZone: string) =>
  dateText(d, currentLocale(), {
    timeZone, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
    ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
  })
// « 22 octobre à 21:04 »: tells two batches of the same kind apart, in headings and link names.
const short = (d: Date, timeZone: string) => ({
  date: dateText(d, currentLocale(), { timeZone, day: "numeric", month: "long" }), time: dateText(d, currentLocale(), { timeZone, hour: "2-digit", minute: "2-digit" }),
})

/**
 * « Envois groupés » (#1101): each batch of emails sent at once from the event, newest first — what
 * it was, when, by whom, to how many, and what became of it, in words. Never who received it.
 * `messageIds`: the messages listed in « Messages envoyés » on the same page, the only ones a
 * « Voir le message » link may point to.
 */
export default function SendBatchList({ items, timeZone, messageIds }: { items: SendBatchView[]; timeZone: string; messageIds: Set<string> }) {
  const t = useTranslations("sentMessages")
  const tBatch = useTranslations("sendBatches")
  return (
    <section aria-labelledby={SEND_BATCHES_ANCHOR} className="space-y-3">
      <FocusTargetHeading id={SEND_BATCHES_ANCHOR} className="text-lg font-semibold text-gray-900">{t("batches.title")}</FocusTargetHeading>
      <p className="text-sm text-gray-700">{t("batches.intro")}</p>
      {items.length === 0 ? (
        <p className="text-sm text-gray-700">{t("batches.none")}</p>
      ) : (
        <ol role="list" className="space-y-3">
          {items.map((b) => {
            const kind = sendBatchKindLabel(tBatch, b.kind)
            const held = heldSentence(tBatch, b.delivery)
            const name = t("batches.name", { kind, ...short(b.createdAt, timeZone) })
            const showMessage = b.targetedMessageId !== null && messageIds.has(b.targetedMessageId)
            return (
              <li key={b.id} className="rounded-xl border border-gray-200 bg-white p-4">
                <article aria-labelledby={`batch-${b.id}`}>
                  <h3 id={`batch-${b.id}`} className="font-medium text-gray-900">
                    {kind}<span className="sr-only">, {t("batches.when", short(b.createdAt, timeZone))}</span>
                  </h3>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                    <dt className="text-gray-600">{t("sentLabel")}</dt>
                    <dd className="text-gray-900">{t.rich("byline", { date: when(b.createdAt, timeZone), author: b.actorName ?? tBatch(b.actorDeleted ? "author.deleted" : "author.unknown"), time: (chunks) => <time dateTime={b.createdAt.toISOString()}>{chunks}</time> })}</dd>
                    <dt className="text-gray-600">{t("to")}</dt>
                    <dd className="text-gray-900">{recipientsText(tBatch, b.delivery.recipients)}</dd>
                    <dt className="text-gray-600">{t("delivery")}</dt>
                    <dd className={b.delivery.failed > 0 ? "font-medium text-red-800" : "text-gray-900"}>{batchDeliveryLabel(tBatch, b.delivery)}</dd>
                  </dl>
                  {held && <p className="mt-2 text-sm text-gray-700">{held}</p>}
                  {(b.inOutbox > 0 || showMessage) && (
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {b.inOutbox > 0 && (
                        <a href={`/admin/settings/notifications?envoi=${encodeURIComponent(b.id)}#emails-envoyes`} className={LINK}>
                          {t.rich(b.failedInOutbox > 0 ? "batches.emailsFailed" : "batches.emails", { count: b.failedInOutbox, name, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                        </a>
                      )}
                      {showMessage && (
                        <a href={`#msg-${b.targetedMessageId}`} className={LINK}>
                          {t.rich("batches.message", { name, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                        </a>
                      )}
                    </p>
                  )}
                </article>
              </li>
            )
          })}
        </ol>
      )}
      <p className="text-xs text-gray-600">{items.length >= SEND_BATCH_LIST_LIMIT && t("batches.limit", { count: SEND_BATCH_LIST_LIMIT })}{t("batches.kept")}</p>
    </section>
  )
}
