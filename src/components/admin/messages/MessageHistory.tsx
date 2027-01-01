// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { currentLocale } from "@/i18n/current"
import { dateText } from "@/lib/dates"
import { useTranslations } from "next-intl"
import type { MessageHistoryItem } from "@/lib/message-history-data"
import { deliveryLabel, pushLabel } from "@/lib/message-history"
import ResendFailedButton from "./ResendFailedButton"

// The year only when it isn't this one (messages are kept 12 months).
const when = (d: Date, timeZone: string) =>
  dateText(d, currentLocale(), {
    timeZone, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
    ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
  })

/**
 * « Messages envoyés » (#467): each targeted message of the event, newest first — when, by whom,
 * to whom and how many, the text sent, and how it was delivered, in words.
 */
export default function MessageHistory({ eventId, items, timeZone }: { eventId: string; items: MessageHistoryItem[]; timeZone: string }) {
  const t = useTranslations("sentMessages")
  return (
    <section aria-labelledby="message-history-heading" className="space-y-3">
      <h2 id="message-history-heading" className="text-lg font-semibold text-gray-900">{t("history.title")}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-gray-700">{t("history.none")}</p>
      ) : (
        <ol role="list" className="space-y-3">
          {items.map((m) => (
            <li key={m.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <article aria-labelledby={`msg-${m.id}`}>
                {/* Reached by « Voir le message » of an « envoi groupé » (#1101): focused by the link, by code only. */}
                <h3 id={`msg-${m.id}`} tabIndex={-1} className="font-medium text-gray-900 break-words scroll-mt-4 focus:outline-none">{m.subject}</h3>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-gray-600">{t("sentLabel")}</dt>
                  <dd className="text-gray-900">{t.rich("byline", { date: when(m.createdAt, timeZone), author: m.authorName, time: (chunks) => <time dateTime={m.createdAt.toISOString()}>{chunks}</time> })}</dd>
                  {m.scheduledFor && (
                    <>
                      <dt className="text-gray-600">{t("history.scheduled")}</dt>
                      <dd className="text-gray-900">{t.rich("history.scheduledFor", { date: when(m.scheduledFor, timeZone), time: (chunks) => <time dateTime={m.scheduledFor!.toISOString()}>{chunks}</time> })}</dd>
                    </>
                  )}
                  <dt className="text-gray-600">{t("to")}</dt>
                  <dd className="text-gray-900">{t("history.audience", { audience: m.audienceLabel, count: m.recipientCount })}</dd>
                  <dt className="text-gray-600">{t("delivery")}</dt>
                  <dd className={m.delivery.failed > 0 ? "font-medium text-red-800" : "text-gray-900"}>
                    {deliveryLabel(t, m.delivery)}
                    {m.delivery.failed > m.retryable && (
                      <span className="block font-normal text-gray-700">
                        {m.retryable === 0 ? t("history.tooOld") : t("history.someTooOld", { count: m.delivery.failed - m.retryable })}
                      </span>
                    )}
                  </dd>
                  {m.push.pushRequested && (
                    <>
                      <dt className="text-gray-600">{t("history.push")}</dt>
                      <dd className="text-gray-900">{pushLabel(t, m.push)}</dd>
                    </>
                  )}
                </dl>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                    {t.rich("history.text", { subject: m.subject, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-3 text-sm text-gray-800">{m.message}</p>
                </details>
                {m.retryable > 0 && (
                  <div className="mt-2">
                    <ResendFailedButton eventId={eventId} messageId={m.id} count={m.retryable} subject={m.subject} />
                  </div>
                )}
              </article>
            </li>
          ))}
        </ol>
      )}
      <p className="text-xs text-gray-600">{t("history.kept")}</p>
    </section>
  )
}
