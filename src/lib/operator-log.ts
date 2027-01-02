// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The operator's decisions (#810): validating, refusing, suspending, deactivating, deleting a
 * space, and the sign-up block list. Kept apart from the organisation's own log (OrgLog), which
 * is deleted with the organisation: a refused or deleted space must still leave a trace, and the
 * block list belongs to no organisation. Labels are copied at the time of the decision, so an
 * entry stays readable after its space or its author is gone. Pure, Prisma-free.
 */

import type { useTranslations } from "next-intl"
import { textForCode } from "./text-for-code"

export const OPERATOR_ACTIONS = [
  "organization.approved",
  "organization.refused",
  "organization.suspended",
  "organization.suspension_lifted",
  "organization.deactivated",
  "organization.reactivated",
  "organization.deleted",
  "organization.entered",
  "organization.inactivity_postponed",
  "organization.inactivity_postponement_cancelled",
  "organization.inactivity_exempted",
  "organization.inactivity_exemption_lifted",
  "blocklist.added",
  "blocklist.removed",
  "signup.closed",
  "signup.opened",
  "auto_approval.activated",
  "auto_approval.until_changed",
  "auto_approval.deactivated",
  "auto_approval.cut_off",
  "auto_approval.expired",
  "auto_approval.reviewed",
  "auto_approval.notice_dismissed",
  "beta.capability_opened",
  "beta.capability_closed",
  "english_site.opened",
  "english_site.closed",
  "language.opened",
  "language.closed",
] as const

export type OperatorAction = (typeof OPERATOR_ACTIONS)[number]

/** The words of an action (operatorJournal, « actions »), or the raw action for an unknown one (an entry older than this list). */
export function operatorActionLabel(t: ReturnType<typeof useTranslations<"operatorJournal">>, action: string): string {
  return textForCode(t, "actions", action) ?? action
}

/**
 * Who decided, when the action can have several origins (#1371): the operator from the super
 * admin space, or the automatic validation. Kept apart from `detail`, which is the human reason
 * shown in the journal.
 */
export type OperatorLogSource = "operator" | "automatic"

export type OperatorLogInput = {
  action: OperatorAction
  actor: { id?: string | null; name?: string | null; email?: string | null } | null | undefined
  entityType: "Organization" | "SignupBlock" | "Platform"
  entityId: string
  /** What the decision was about, readable on its own: « Fête du village (fete-du-village) », « spam@example.org ». */
  target: string
  /** The reason given, when there is one (suspension, block). */
  detail?: string | null
  /** How the decision was taken, when it matters (automatic validation, #1371). */
  source?: OperatorLogSource
}

/** The row to store. */
export function operatorLogData(input: OperatorLogInput) {
  return {
    action: input.action,
    actorId: input.actor?.id ?? null,
    actorLabel: input.actor?.name?.trim() || input.actor?.email?.trim() || null,
    entityType: input.entityType,
    entityId: input.entityId,
    target: input.target,
    detail: input.detail?.trim() || null,
    ...(input.source ? { source: input.source } : {}),
  }
}

/** An organisation as a target: its name and identifier, as they were at the decision. */
export function organizationTarget(org: { name: string; slug: string }): string {
  return `${org.name} (${org.slug})`
}

type Db = { operatorLog: { create(args: { data: ReturnType<typeof operatorLogData> }): Promise<unknown> } }

export async function logOperator(db: Db, input: OperatorLogInput): Promise<void> {
  await db.operatorLog.create({ data: operatorLogData(input) })
}
