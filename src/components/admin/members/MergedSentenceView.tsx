// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import Link from "next/link"
import { useTranslations } from "next-intl"
import { formatRecordDay, type MemberRecordState } from "@/lib/member-record-state"
import { RETENTION_DAYS } from "@/lib/retention"

/**
 * An absorbed record's explanation (#1014), on its row in the members list and on its own page:
 * the kept record's name links to it, the deletion day is a <time>, a « · » separator is
 * decorative (read inconsistently by screen readers, the clauses stand on their own).
 */
export default function MergedSentenceView({ state, where }: { state: Extract<MemberRecordState, { kind: "merged" }>; where: "row" | "page" }) {
  const t = useTranslations("memberRecord")
  return t.rich(`${where}.${state.keptName ? "known" : "unknown"}`, {
    name: state.keptName ?? "",
    days: RETENTION_DAYS.mergedMemberTombstone,
    date: formatRecordDay(state.deletionDay),
    kept: (name) => state.keptId ? (
      <Link href={`/admin/members/${state.keptId}`} className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        {name}
      </Link>
    ) : name,
    dot: (dot) => <span aria-hidden="true">{dot}</span>,
    day: (day) => <time dateTime={state.deletionDay}>{day}</time>,
  })
}
