// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"

/**
 * Pure logic of the bulk deletion of members (#1305): which selected records can go, which stay
 * (and why), and the sentence the members list announces afterwards.
 *
 * The rule is the single-member one (`memberDeletionEligibility`) with the one owner-decided
 * difference: an active record with no registration is deleted directly, because the explicit
 * confirmation of the selection replaces the deactivation step that made cleaning an imported CSV
 * so long. Records with a registration and merged tombstones stay excluded, exactly as before.
 *
 * No Prisma import (CLAUDE.md): the members list imports this module on the client, and the
 * server route reuses it through member-deletion-transaction.ts.
 */

import { MEMBER_DELETION_REASON, memberDeletionEligibility } from "./member-deletion"

/** Most ids one request accepts. The client sends a bigger selection in batches of this size. */
export const BULK_DELETE_MAX = 500
/** How many ids the server handles in one transaction (a request may need several). */
export const BULK_DELETE_BATCH_SIZE = 100

export type BulkDeletionSkipReason = "registrations" | "merged" | "notFound"

export interface BulkDeletionMember {
  id: string
  firstName: string
  lastName: string
  active: boolean
  mergedIntoId: string | null
}

export interface BulkDeletionSkipped {
  id: string
  /** Inscriptions to keep, a merged tombstone, or an id that isn't this organisation's. */
  reason: BulkDeletionSkipReason
  /** « Prénom Nom », or null when the record isn't found (or is a nameless tombstone). */
  name: string | null
}

export interface BulkDeletionPartition<M extends BulkDeletionMember> {
  deletable: M[]
  skipped: BulkDeletionSkipped[]
}

/** The selection's outcome, as the route returns it and as this module words it. */
export interface BulkDeletionResult {
  deleted: string[]
  skipped: BulkDeletionSkipped[]
  /**
   * Records left because of their registrations that were deactivated instead (#1307), when
   * « Désactiver les membres qui ne peuvent pas être supprimés » was checked. Empty otherwise.
   */
  deactivated: string[]
}

type BulkDeletionDecision = { eligible: true } | { eligible: false; reason: Exclude<BulkDeletionSkipReason, "notFound"> }

const displayName = (member: BulkDeletionMember): string | null => `${member.firstName} ${member.lastName}`.trim() || null

/**
 * Whether one selected record can be deleted by the bulk action. Reuses the single-member rule
 * with `allowActive`, and maps its refusal to the result's reason (the "active" refusal can't
 * happen here). `registrationCount` must count every Registration row, every status included.
 */
export function bulkDeletionEligibility(member: BulkDeletionMember, registrationCount: number): BulkDeletionDecision {
  const verdict = memberDeletionEligibility(member, registrationCount, { allowActive: true })
  if (verdict.eligible) return { eligible: true }
  return {
    eligible: false,
    reason: verdict.reason === MEMBER_DELETION_REASON.tombstone ? "merged" : "registrations",
  }
}

/**
 * Splits the requested ids into the records to delete and the ones to skip, in the ids' order and
 * once per id. An id missing from `members` is "not found": the org-scoped client never returns
 * another organisation's record, so that is also how a foreign id is ignored.
 */
export function partitionMembersForBulkDeletion<M extends BulkDeletionMember>(
  ids: readonly string[],
  members: readonly M[],
  registrationCounts: ReadonlyMap<string, number>,
): BulkDeletionPartition<M> {
  const byId = new Map(members.map((member) => [member.id, member]))
  const deletable: M[] = []
  const skipped: BulkDeletionSkipped[] = []
  const seen = new Set<string>()

  for (const id of ids) {
    if (seen.has(id)) continue
    seen.add(id)
    const member = byId.get(id)
    if (!member) {
      skipped.push({ id, reason: "notFound", name: null })
      continue
    }
    const decision = bulkDeletionEligibility(member, registrationCounts.get(id) ?? 0)
    if (decision.eligible) deletable.push(member)
    else skipped.push({ id, reason: decision.reason, name: displayName(member) })
  }

  return { deletable, skipped }
}

type Texts = ReturnType<typeof useTranslations<"members">>

/** At most this many names are read out; the rest are counted (« et 190 autres »). */
export const BULK_RESULT_NAMES_MAX = 10

const names = (t: Texts, skipped: BulkDeletionSkipped[]) => {
  const found = skipped.map((entry) => entry.name).filter((name): name is string => !!name)
  if (found.length === 0) return ""
  const shown = found.slice(0, BULK_RESULT_NAMES_MAX).join(", ")
  const rest = found.length - BULK_RESULT_NAMES_MAX
  return rest > 0 ? t("bulk.namesMore", { names: shown, count: rest }) : t("bulk.names", { names: shown })
}

/**
 * What the list announces after a bulk deletion, e.g. « 198 membres supprimés. 3 laissés car ils
 * ont des inscriptions : Anne Favre, Marc Rochat, Léa Dubois. Vous pouvez les effacer depuis leur
 * fiche. » Singular, plural and the all-or-none cases are worded explicitly.
 *
 * With `deactivateKept` (#1307), the members kept for their registrations that were still active
 * were deactivated in the same transaction: they are named as « désactivés », and the ones already
 * inactive before the action stay « laissés » (never counted as deactivated twice).
 */
export function bulkDeletionResultText(t: Texts, result: BulkDeletionResult, deactivateKept = false): string {
  const parts = [t("bulk.deleted", { count: result.deleted.length })]
  const withRegistrations = result.skipped.filter((entry) => entry.reason === "registrations")
  const deactivatedIds = new Set(result.deactivated)
  const deactivated = withRegistrations.filter((entry) => deactivatedIds.has(entry.id))
  const left = withRegistrations.filter((entry) => !deactivatedIds.has(entry.id))

  const say = (key: "deactivatedKept" | "inactiveKept" | "kept" | "mergedKept", entries: BulkDeletionSkipped[]) => {
    if (entries.length > 0) parts.push(t(`bulk.${key}`, { count: entries.length, names: names(t, entries) }))
  }
  if (deactivateKept) {
    say("deactivatedKept", deactivated)
    say("inactiveKept", left)
  } else {
    say("kept", left)
  }
  say("mergedKept", result.skipped.filter((entry) => entry.reason === "merged"))

  const notFound = result.skipped.filter((entry) => entry.reason === "notFound").length
  if (notFound > 0) parts.push(t("bulk.notFound", { count: notFound }))

  return parts.join(" ")
}

/**
 * The checkbox's label, with the number of selected members that have registrations when the list
 * already knows it (`null` when an unknown count means the number can't be stated).
 */
export function bulkDeactivateKeptLabel(t: Texts, withRegistrations: number | null): string {
  if (withRegistrations === null || withRegistrations <= 0) return t("bulk.deactivateKept.unknown")
  return t("bulk.deactivateKept.known", { count: withRegistrations })
}

/**
 * How many selected members have at least one registration, from the counts the members list
 * already loaded (`Member.registrationCount`), without any extra request. `null` when a selected
 * member's count is unknown: the label then stays without a number instead of guessing.
 */
export function selectedWithRegistrationsCount(
  members: readonly { id: string; registrationCount?: number }[],
  selectedIds: ReadonlySet<string>,
): number | null {
  const selected = members.filter((member) => selectedIds.has(member.id))
  if (selected.some((member) => typeof member.registrationCount !== "number")) return null
  return selected.filter((member) => (member.registrationCount ?? 0) > 0).length
}
