// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * The operator's decisions (#810): validating, refusing, suspending, deactivating, deleting a
 * space, and the sign-up block list. Kept apart from the organisation's own log (OrgLog), which
 * is deleted with the organisation: a refused or deleted space must still leave a trace, and the
 * block list belongs to no organisation. Labels are copied at the time of the decision, so an
 * entry stays readable after its space or its author is gone. Pure, Prisma-free.
 */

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
] as const

export type OperatorAction = (typeof OPERATOR_ACTIONS)[number]

export const OPERATOR_ACTION_LABELS: Record<OperatorAction, string> = {
  "organization.approved": "Espace validé",
  "organization.refused": "Espace refusé et supprimé",
  "organization.suspended": "Organisation suspendue",
  "organization.suspension_lifted": "Suspension levée",
  "organization.deactivated": "Organisation désactivée",
  "organization.reactivated": "Organisation réactivée",
  "organization.deleted": "Organisation supprimée",
  "organization.entered": "Entrée dans l'administration de l'organisation",
  "organization.inactivity_postponed": "Vérification d'inactivité reportée",
  "organization.inactivity_postponement_cancelled": "Report de la vérification d'inactivité annulé",
  "organization.inactivity_exempted": "Jamais désactivée automatiquement",
  "organization.inactivity_exemption_lifted": "Vérification d'inactivité rétablie",
  "blocklist.added": "Ajout à la liste de blocage",
  "blocklist.removed": "Retrait de la liste de blocage",
  "signup.closed": "Inscriptions fermées",
  "signup.opened": "Inscriptions rouvertes",
  "auto_approval.activated": "Validation automatique activée",
  "auto_approval.until_changed": "Date de fin de la validation automatique modifiée",
  "auto_approval.deactivated": "Validation automatique désactivée",
  "auto_approval.cut_off": "Validation automatique coupée par le plafond",
  "auto_approval.expired": "Validation automatique expirée",
  "auto_approval.reviewed": "Espace validé automatiquement relu",
  "auto_approval.notice_dismissed": "Avis de coupure de la validation automatique masqué",
  "beta.capability_opened": "Fonction bêta ouverte à l'essai",
  "beta.capability_closed": "Fonction bêta fermée aux nouvelles adoptions",
}

/** The label of an action, or the raw action for an unknown one (an entry older than this list). */
export function operatorActionLabel(action: string): string {
  return (OPERATOR_ACTION_LABELS as Record<string, string>)[action] ?? action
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
