// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { conditionLine, scopeLine, confirmedLine, numberNote, rowLabel, waitingLine, type AnswerSummary as Summary } from "@/lib/question-answer-summary"

const linkClass =
  "text-sm font-medium text-blue-700 underline underline-offset-2 hover:text-blue-900 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"

/**
 * « Synthèse des réponses » of the Questions page (#686): one table per question, counts only, no
 * chart. Server-rendered: the « État au » line says when it was computed.
 */
export default function AnswerSummary({ eventId, summary, stamp }: { eventId: string; summary: Summary; stamp: string }) {
  const t = useTranslations("questions")
  const base = `/api/admin/events/${eventId}/export`
  const waiting = summary.waitingCount > 0
  const empty = summary.questions.length === 0
    ? t("summary.noQuestion")
    : summary.confirmedCount === 0
      ? t("summary.noneConfirmed", { waiting: waiting ? ` ${waitingLine(t, summary.waitingCount)}.` : "" })
      : null

  return (
    <section aria-labelledby="answers-summary" className="space-y-3">
      <div>
        <h2 id="answers-summary" className="text-sm font-semibold text-gray-900">{t("summary.title")}</h2>
        <p className="text-xs text-gray-600 mt-0.5">{stamp}</p>
      </div>
      {empty ? (
        <p className="text-sm text-gray-700">{empty}</p>
      ) : (
        <>
          <p className="text-sm text-gray-700">
            {t.rich("summary.intro", {
              confirmed: confirmedLine(t, summary.confirmedCount), waiting: waiting ? t("summary.andWaiting", { waiting: waitingLine(t, summary.waitingCount) }) : "",
              strong: (chunks) => <strong>{chunks}</strong>,
            })}
          </p>
          <ul role="list" className="flex flex-wrap gap-x-6 gap-y-1">
            <li>
              <a href={`${base}/answers`} download className={linkClass}>
                {t.rich("summary.csv", { span: (chunks) => <span className="sr-only">{chunks}</span> })}
              </a>
            </li>
            <li>
              <a href={`${base}/sheets/answers`} target="_blank" rel="noopener" className={linkClass}>
                {t.rich("summary.print", { span: (chunks) => <span className="sr-only">{chunks}</span> })}
                <span aria-hidden="true" className="ml-1 font-normal text-gray-500">↗</span>
              </a>
            </li>
          </ul>
          <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
            {summary.questions.map((q) => (
              // A follow-up (#1016) right after its parent, set in; its caption says whom it was asked to.
              <div key={q.id} className={q.condition ? "py-3 pl-8 pr-4" : "px-4 py-3"}>
                <table className="w-full text-sm border-collapse">
                  <caption className="text-left text-sm font-semibold text-gray-900 mb-1">
                    {q.label}
                    {q.condition && <span className="block text-xs font-normal text-gray-600">{conditionLine(t, q.condition, waiting)}</span>}
                    {q.scope && <span className="block text-xs font-normal text-gray-600">{scopeLine(t, q.scope, waiting)}</span>}
                    {q.type === "multiple" && <span className="block text-xs font-normal text-gray-600">{t("summary.multiple")}</span>}
                    {q.type === "number" && <span className="block text-xs font-normal text-gray-600">{numberNote(t, waiting)}</span>}
                  </caption>
                  <thead>
                    <tr className="border-b-2 border-gray-400">
                      <th scope="col" className="text-left text-xs font-medium text-gray-700 py-1 pr-2">{t("summary.answer")}</th>
                      <th scope="col" className="text-right text-xs font-medium text-gray-700 py-1 pl-2 w-24">{t("summary.confirmed")}</th>
                      {waiting && <th scope="col" className="text-right text-xs font-medium text-gray-700 py-1 pl-2 w-24">{t("summary.waiting")}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {q.rows.map((r) => (
                      <tr key={`${r.kind}:${r.answer}`} className="border-b border-gray-200 last:border-b-0">
                        <th scope="row" className={`text-left py-1 pr-2 break-words ${r.kind === "none" || r.kind === "removed" ? "font-normal text-gray-700 italic" : r.kind === "total" ? "font-semibold text-gray-900" : "font-normal text-gray-900"}`}>{rowLabel(t, r)}</th>
                        <td className={`text-right tabular-nums py-1 pl-2 ${r.kind === "total" ? "font-semibold" : ""}`}>{r.confirmed}</td>
                        {waiting && <td className={`text-right tabular-nums py-1 pl-2 ${r.kind === "total" ? "font-semibold" : ""}`}>{r.waiting}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
