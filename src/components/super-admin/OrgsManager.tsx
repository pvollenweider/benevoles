"use client"

// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { useTranslations } from "next-intl"
import { useId, useState, useTransition } from "react"
import { requestJson } from "@/lib/use-submit"
import { announce } from "@/lib/announce"
import { toggleOrgRecap } from "@/lib/action-recap"
import ConfirmActionModal from "@/components/admin/ConfirmActionModal"
import { useRouter } from "next/navigation"
import Link from "next/link"
import SortTh from "@/components/admin/members/SortTh"
import { ORG_SORT_LABELS, ORG_STATE_LABELS, orgSortKey, orgState, type OrgSortCol } from "@/lib/super-admin-tables"
import { nextSort, sortAnnouncement, sortParam, sortRows, urlWithSort, type SortState } from "@/lib/table-sort"
import { ORG_ACTIVITY_FILTER_HREF, type EventActivityTone } from "@/lib/org-list-activity"
import LimitHitsList from "@/components/super-admin/LimitHitsList"
import { LIMIT_HITS_ANCHOR, LIMIT_HITS_DAYS, TRUNCATED_SENTENCE, type OrgLimitHits } from "@/lib/limit-hits-view"

type OrgCount = {
  events: number
  admins: number
  volunteers: number
}

type Org = {
  id: string
  name: string
  slug: string
  active: boolean
  suspendedAt: string | null
  publicationApprovedAt?: string | null
  outboundEmailApprovedAt?: string | null
  /** Set by the automatic validation (#1371); the mark stays, the review date clears « à relire ». */
  autoApprovedAt?: string | null
  autoApprovalReviewedAt?: string | null
  createdAt: string
  /** « 9 oct. 2026 », formatted by the page. */
  createdLabel: string
  /** « À venir le 12 nov. » (#1078), and its sort key; both computed by the page. */
  activityLabel: string
  /** Pill tone of that label (ongoing, soon, later); past and none stay plain text. */
  activityTone: EventActivityTone
  activityRank: number
  /** « Propriétaire jamais activé (lien expiré le 3 nov.) »; null when an owner account is active. */
  ownerLabel: string | null
  /** Whether that line calls for action (link expired, no owner account), not a link still valid. */
  ownerAlert: boolean
  _count: OrgCount
}

type Props = {
  initialOrgs: Org[]
  /** From `?tri=`: the sort chosen before a reload (#820). */
  initialSort?: SortState<OrgSortCol>
  /** From `?filtre=auto-a-relire`: only the automatic validations not reread yet (#1371). */
  filter?: boolean
  /** From `?filtre=activite-proche`: only spaces with an event ongoing or within 30 days (#1415). */
  activityFilter?: boolean
  /** Sending limits reached in the last days (#1100), grouped by organisation; empty: no block. */
  limitHits?: OrgLimitHits[]
  /** « Heures de Zurich. », the zone of the block's times. */
  limitHitsZone?: string
  /** Only the latest hourly rows were read. */
  limitHitsTruncated?: boolean
}

const STATE_TONE: Record<ReturnType<typeof orgState>, string> = {
  active: "text-gray-700",
  pending: "text-amber-800",
  deactivated: "text-red-700",
  suspended: "text-red-700",
}

/** DESIGN.md status pairs: green ongoing, amber within 7 days, neutral later. Past and none get no pill. */
const ACTIVITY_TONE: Record<EventActivityTone, string | null> = {
  ongoing: "bg-green-100 text-green-800",
  soon: "bg-amber-100 text-amber-800",
  later: "bg-gray-100 text-gray-700",
  past: null,
  none: null,
}

export default function OrgsManager({ initialOrgs, initialSort = { col: null, dir: "asc" }, filter = false, activityFilter = false, limitHits = [], limitHitsZone = "", limitHitsTruncated = false }: Props) {
  const t = useTranslations("operatorOrgs")
  const tLimits = useTranslations("operatorLimits")
  const tConfirm = useTranslations("operatorConfirmations")
  const hitOrgIds = new Set(limitHits.map((g) => g.key))
  const router = useRouter()
  const [sort, setSort] = useState(initialSort)
  const [sortStatus, setSortStatus] = useState("")
  const captionId = useId()
  const orgs = sortRows(initialOrgs, sort, orgSortKey)
  // The filter link keeps the sort chosen in the URL, so switching filter never resets the table.
  const sortQuery = sortParam(sort)
  const activityFilterHref = sortQuery ? `${ORG_ACTIVITY_FILTER_HREF}&tri=${sortQuery}` : ORG_ACTIVITY_FILTER_HREF
  const allOrgsHref = sortQuery ? `/super-admin/organizations?tri=${sortQuery}` : "/super-admin/organizations"

  function toggleSort(col: OrgSortCol) {
    const next = nextSort(sort, col)
    setSort(next)
    // In the URL, so the order survives a reload; replaceState, not a new history entry per click.
    window.history.replaceState(null, "", urlWithSort(window.location.href, next))
    announce(setSortStatus, sortAnnouncement(next, ORG_SORT_LABELS))
  }
  const [, startTransition] = useTransition()

  function refresh() {
    startTransition(() => router.refresh())
  }

  // A toggle waits for its confirmation (#379); a failure stays in the dialog.
  const [pending, setPending] = useState<Org | null>(null)
  const [busy, setBusy] = useState(false)
  const [pendingError, setPendingError] = useState<string | null>(null)
  const [outcome, setOutcome] = useState("")

  function toggleActive(org: Org) {
    setPendingError(null)
    setPending(org)
  }

  async function runToggle(org: Org) {
    setBusy(true)
    setPendingError(null)
    const result = await requestJson(() => fetch(`/api/super-admin/organizations/${org.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !org.active }),
    }), t("failed"))
    setBusy(false)
    if (!result.ok) { setPendingError(result.error); return }
    setPending(null)
    announce(setOutcome, org.active ? t("deactivated", { name: org.name }) : t("reactivated", { name: org.name }))
    refresh()
  }

  return (
    <div className="space-y-5">
      {pending && (
        <ConfirmActionModal recap={toggleOrgRecap(tConfirm, pending.name, pending.active)} busy={busy} error={pendingError} onConfirm={() => void runToggle(pending)} onCancel={() => setPending(null)} />
      )}
      <p role="status" className={outcome ? "text-sm text-gray-800 bg-green-50 border border-green-200 rounded-xl px-3 py-2" : "sr-only"}>{outcome}</p>
      <p role="status" className="sr-only">{sortStatus}</p>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{t("title")}</h1>
          <p className="text-sm text-gray-500">
            {t("count", { count: orgs.length })}
          </p>
        </div>
        <Link
          href="/super-admin/organizations/new"
          className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700"
        >
          {t("new")}
        </Link>
      </div>

      {filter && (
        <p className="text-sm text-gray-700">
          {t("review.only")}{" "}
          <Link href="/super-admin/organizations" className="inline-flex min-h-6 items-center px-1 text-blue-700 underline underline-offset-2 hover:text-blue-800 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("seeAll")}
          </Link>
        </p>
      )}

      {activityFilter ? (
        <p className="text-sm text-gray-700">
          {t("activity.only")}{" "}
          <Link href={allOrgsHref} className="inline-flex min-h-6 items-center px-1 text-blue-700 underline underline-offset-2 hover:text-blue-800 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("seeAll")}
          </Link>
        </p>
      ) : (
        <p className="text-sm text-gray-700">
          <Link href={activityFilterHref} className="inline-flex min-h-6 items-center px-1 text-blue-700 underline underline-offset-2 hover:text-blue-800 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {t("activity.filter")}
          </Link>
        </p>
      )}

      {limitHits.length > 0 && (
        <section aria-labelledby="send-limit-hits-heading" className="bg-white border border-gray-200 rounded-xl p-4">
          <h2 id="send-limit-hits-heading" className="text-base font-semibold text-gray-900">{tLimits("title")}</h2>
          <p className="text-sm text-gray-700 mt-0.5 mb-3">
            {tLimits("intro", { days: LIMIT_HITS_DAYS, zone: limitHitsZone })}{limitHitsTruncated && ` ${TRUNCATED_SENTENCE}`}
          </p>
          <LimitHitsList groups={limitHits} />
        </section>
      )}

      {limitHits.length > 0 && <h2 className="sr-only">{t("listTitle")}</h2>}
      {orgs.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          {filter
            ? t("review.none")
            : activityFilter
              ? t("activity.none")
              : t("none")}
        </div>
      ) : (
        // Focusable region so a keyboard user can scroll the table sideways on a narrow screen.
        <div tabIndex={0} role="region" aria-labelledby={captionId} className="bg-white border border-gray-200 rounded-xl overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
          <table className="w-full text-sm">
            <caption id={captionId} className="sr-only">{activityFilter ? t("activity.caption") : t("caption")}</caption>
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>
                <SortTh col="nom" label={t("columns.name")} sortCol={sort.col} sortDir={sort.dir} onSort={toggleSort} />
                <SortTh col="etat" label={t("columns.state")} sortCol={sort.col} sortDir={sort.dir} onSort={toggleSort} />
                <SortTh col="activite" label={t("columns.activity")} sortCol={sort.col} sortDir={sort.dir} onSort={toggleSort} />
                <SortTh col="slug" label={t("columns.slug")} sortCol={sort.col} sortDir={sort.dir} onSort={toggleSort} />
                <SortTh col="creation" label={t("columns.created")} sortCol={sort.col} sortDir={sort.dir} onSort={toggleSort} />
                <SortTh col="evenements" label={t("columns.events")} align="right" sortCol={sort.col} sortDir={sort.dir} onSort={toggleSort} />
                <SortTh col="admins" label={t("columns.admins")} align="right" sortCol={sort.col} sortDir={sort.dir} onSort={toggleSort} />
                <SortTh col="membres" label={t("columns.members")} align="right" sortCol={sort.col} sortDir={sort.dir} onSort={toggleSort} />
                <th scope="col" className="text-right px-4 py-2 font-medium"><span className="sr-only">{t("columns.actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((org) => (
                <tr key={org.id} className="border-t border-gray-100" /* no opacity on an inactive row: it took the text under 4.5:1; the label says the state */>
                  <td className="px-4 py-3">
                    <Link
                      href={`/super-admin/organizations/${org.slug}`}
                      className="font-medium text-gray-900 hover:text-blue-600"
                    >
                      {org.name}
                    </Link>
                    {hitOrgIds.has(org.id) && (
                      <>
                        <span className="sr-only">. </span>
                        <Link
                          href={`/super-admin/organizations/${org.slug}#${LIMIT_HITS_ANCHOR}`}
                          className="block w-fit mt-1 py-0.5 text-xs text-blue-700 underline underline-offset-2 hover:text-blue-800 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                        >
                          {t.rich("limit", { name: org.name, span: (chunks) => <span className="sr-only">{chunks}</span> })}
                        </Link>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs min-w-[8rem]">
                    <span className={STATE_TONE[orgState(org)]}>{ORG_STATE_LABELS[orgState(org)]}</span>
                    {org.ownerLabel && (
                      <>
                        {/* The line break alone runs both texts together in a screen reader. */}
                        <span className="sr-only">. </span>
                        <span className={`block mt-0.5 ${org.ownerAlert ? "text-amber-800" : "text-gray-600"}`}>{org.ownerLabel}</span>
                      </>
                    )}
                    {org.autoApprovedAt && !org.autoApprovalReviewedAt && (
                      <>
                        <span className="sr-only">. </span>
                        <span className="block mt-0.5 text-amber-800">{t("review.pending")}</span>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs min-w-[7.5rem]">
                    {ACTIVITY_TONE[org.activityTone] ? (
                      <span className={`inline-block rounded-lg px-2 py-0.5 font-medium ${ACTIVITY_TONE[org.activityTone]}`}>
                        {org.activityLabel}
                      </span>
                    ) : (
                      <span className="text-gray-700">{org.activityLabel}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">{org.slug}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{org.createdLabel}</td>
                  <td className="px-4 py-3 text-right text-gray-600">{org._count.events}</td>
                  <td className="px-4 py-3 text-right text-gray-600">{org._count.admins}</td>
                  <td className="px-4 py-3 text-right text-gray-600">{org._count.volunteers}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-3">
                      <Link
                        href={`/super-admin/organizations/${org.slug}`}
                        className="text-xs text-gray-500 hover:text-blue-600"
                      >
                        {t("detail")}
                      </Link>
                      {/* A suspended organisation (#810) is only handled from its detail page. */}
                      {!org.suspendedAt && (
                        <button
                          type="button"
                          onClick={() => toggleActive(org)}
                          aria-label={t("toggleNamed", { active: String(org.active), name: org.name })}
                          className={`text-xs ${org.active ? "text-gray-600 hover:text-red-700" : "text-gray-600 hover:text-green-700"}`}
                        >
                          {org.active ? t("deactivate") : t("reactivate")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
