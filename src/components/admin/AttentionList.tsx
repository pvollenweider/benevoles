// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { colon } from "@/i18n/current"
import { useTranslations } from "next-intl"
import Link from "next/link"
import type { AttentionItem } from "@/lib/attention"
import ArchiveFromList from "@/components/admin/ArchiveFromList"
import ArchiveManyFromList from "@/components/admin/ArchiveManyFromList"

const SEVERITY = {
  high: "bg-red-100 text-red-800",
  medium: "bg-amber-100 text-amber-900",
  low: "bg-gray-100 text-gray-700",
} as const

/** Focused once an item's own action removed it (« L'archiver », #1098). */
export const ATTENTION_HEADING_ID = "attention-heading"

/**
 * « Ce qui demande votre attention » on the dashboard (#372), most urgent first. « L'archiver »
 * archives in place (#1098): render it inside an AnnounceProvider.
 */
export default function AttentionList({ items }: { items: AttentionItem[] }) {
  const t = useTranslations("dashboard")
  return (
    <section aria-labelledby={ATTENTION_HEADING_ID} className="space-y-3">
      {/* Focused by code only (tabIndex -1, DESIGN.md exception). */}
      <h2 id={ATTENTION_HEADING_ID} tabIndex={-1} className="text-base font-semibold text-gray-900 focus:outline-none">
        {t("attention.title")}
      </h2>
      {items.length === 0 ? (
        <p className="bg-white border border-gray-200 rounded-xl p-4 text-sm text-gray-600">
          {t("attention.none")}
        </p>
      ) : (
        // role="list": Safari/VoiceOver drops list semantics once Tailwind removes the bullets.
        <ul role="list" className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-xs text-gray-600">
                  <span className={`inline-block rounded-full px-2 py-0.5 font-semibold mr-2 ${SEVERITY[item.severity]}`}>
                    {item.severity === "high" && <span aria-hidden="true">⚠ </span>}
                    {t(`attention.severity.${item.severity}`)}
                  </span>
                  <span className="sr-only">{colon()}</span>
                  {item.eventTitle}
                </p>
                <p className="text-sm text-gray-900 mt-1">{item.message}</p>
              </div>
              {item.archiveEvents ? (
                <div className="min-w-0 max-w-full sm:max-w-md w-full sm:w-auto">
                  <ArchiveManyFromList events={item.archiveEvents} focusId={ATTENTION_HEADING_ID} />
                </div>
              ) : item.archiveEventId ? (
                <div className="min-w-0 max-w-full sm:max-w-sm">
                  <ArchiveFromList eventId={item.archiveEventId} eventTitle={item.eventTitle} focusId={ATTENTION_HEADING_ID} />
                </div>
              ) : (
              <Link
                href={item.href}
                className="inline-block py-1 text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 flex-shrink-0 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                {item.action}
                <span className="sr-only">{colon()}{item.eventTitle}</span>
              </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
