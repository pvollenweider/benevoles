// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import { ORG_INACTIVE_REASON } from "@/lib/outbox-org-cancel-reason"
import { ORG_PENDING_REASON } from "@/lib/outbox-org-pending-reason"
import { MAX_ATTEMPTS, type NotificationKind, type NotificationPayload } from "./notifications/types"
import type { SmtpOutcome, SmtpReason } from "./notifications/smtp-outcome"
import { MERGED_MEMBER_CANCEL_REASON } from "./outbox-merge-cancel-reason"
import { MEMBER_DELETED_CANCEL_REASON } from "./outbox-member-deleted-reason"
import { ACCOUNT_LINK_REVOKED_REASON, LEADER_LINK_REVOKED_REASON, AVAILABILITY_LINK_REVOKED_REASON, REPLACEMENT_CALL_OVER_REASON, REPLACEMENT_LINK_REVOKED_REASON, MEMBER_ADDRESS_CHANGED_REASON, PERSONAL_LINK_REVOKED_REASON } from "./outbox-address-changed-reason"

/**
 * The email delivery page of an organization (#382): how an outbox row reads for an admin.
 * Pure; the loader decrypts the payload and passes only what's shown (recipient, kind, dates).
 */

/**
 * `NotificationOutbox.lastError` (#598): a compact, structured code — never the raw SMTP reply,
 * which can carry the recipient address and internal host names (see classifySmtpOutcome).
 * `encodeOutcomeReason` is what `deliverOutbox` stores; `outboxErrorSentence` is what the
 * delivery page shows, for both a freshly stored code and a row written before this change (an
 * old raw `lastError` isn't recognized as the structured format and falls through to a neutral
 * sentence — never displayed as is).
 */
const OUTCOME_REASON_PREFIX = "smtp"

export type OutcomeReasonCode = { outcome: SmtpOutcome; reason: SmtpReason | null; responseCode: number | null; enhancedStatus: string | null }

export function encodeOutcomeReason(c: OutcomeReasonCode): string {
  return [OUTCOME_REASON_PREFIX, c.outcome, c.reason ?? "-", c.responseCode ?? "-", c.enhancedStatus ?? "-"].join(":")
}

function decodeOutcomeReason(stored: string): OutcomeReasonCode | null {
  const parts = stored.split(":")
  if (parts.length !== 5 || parts[0] !== OUTCOME_REASON_PREFIX) return null
  const [, outcome, reason, responseCode, enhancedStatus] = parts
  return {
    outcome: outcome as SmtpOutcome,
    reason: reason === "-" ? null : (reason as SmtpReason),
    responseCode: responseCode === "-" ? null : Number(responseCode),
    enhancedStatus: enhancedStatus === "-" ? null : enhancedStatus,
  }
}

/** Plain French sentence for a permanent reason — states only what is proven, never "délivré". */
const PERMANENT_REASON_TEXT: Partial<Record<SmtpReason, string>> = {
  mailbox_unknown: "boîte aux lettres introuvable",
  mailbox_disabled: "boîte aux lettres désactivée",
  mailbox_full: "boîte aux lettres pleine",
  domain_not_found: "domaine introuvable",
  policy_rejected: "rejeté par la politique du serveur destinataire",
  bounced_after_acceptance: "refusé par le serveur destinataire après l'acceptation par notre relais",
}

const TEMPORARY_REASON_TEXT: Partial<Record<SmtpReason, string>> = {
  timeout: "délai dépassé",
  relay_error: "rejeté par notre propre serveur d'envoi",
  mailbox_full: "boîte aux lettres pleine",
}

function sentenceFor(c: OutcomeReasonCode): string {
  if (c.outcome === "rejected_permanent") {
    const detail = c.reason ? PERMANENT_REASON_TEXT[c.reason] : undefined
    return detail
      ? `Refus définitif du serveur d'envoi (motif indiqué : ${detail}). Adresse à vérifier.`
      : "Refus définitif du serveur d'envoi. Adresse à vérifier."
  }
  if (c.outcome === "failed_temporary") {
    const detail = c.reason ? TEMPORARY_REASON_TEXT[c.reason] : undefined
    return detail
      ? `Incident temporaire (${detail}) : nouvel essai prévu.`
      : "Incident temporaire côté serveur d'envoi : nouvel essai prévu."
  }
  if (c.outcome === "accepted_by_relay") return "Accepté par le serveur d'envoi."
  return "Échec non classé par le serveur d'envoi."
}

/**
 * Short French label of an outcome, lowercase, used wherever a member's own delivery history is
 * shown (the data export, #598) — never "délivré", only what is proven.
 */
export const OUTCOME_LABEL_FR: Record<SmtpOutcome, string> = {
  accepted_by_relay: "accepté par le serveur d'envoi",
  rejected_permanent: "refus définitif",
  failed_temporary: "échec temporaire",
  unknown: "non classé",
}

/** Short French label of a reason, for the same uses as OUTCOME_LABEL_FR. */
export const REASON_LABEL_FR: Record<SmtpReason, string> = {
  mailbox_unknown: "boîte aux lettres introuvable",
  mailbox_disabled: "boîte aux lettres désactivée",
  mailbox_full: "boîte aux lettres pleine",
  domain_not_found: "domaine introuvable",
  policy_rejected: "rejeté par la politique du serveur destinataire",
  relay_error: "rejeté par notre propre serveur d'envoi",
  timeout: "délai dépassé",
  bounced_after_acceptance: "refusé après l'acceptation par le relais",
  other: "cause non précisée",
}

/**
 * The sentence shown on the delivery page for a row's `lastError`: null when there is none,
 * the normalized sentence for a structured code, and a neutral sentence — never the raw text —
 * for anything else (rows written before #598).
 */
export function outboxErrorSentence(lastError: string | null): string | null {
  if (!lastError) return null
  if (lastError === MERGED_MEMBER_CANCEL_REASON) return "Annulé : fiche fusionnée avec une autre."
  if (lastError === MEMBER_DELETED_CANCEL_REASON) return "Annulé : membre supprimé."
  if (lastError === MEMBER_ADDRESS_CHANGED_REASON) return "Annulé : l'adresse du membre a changé depuis la mise en file. Rien n'est parti vers l'ancienne adresse ; renvoyez ce message s'il doit le recevoir à la nouvelle."
  if (lastError === PERSONAL_LINK_REVOKED_REASON) return "Annulé : le lien personnel de cet email a été remplacé depuis la mise en file."
  if (lastError === ACCOUNT_LINK_REVOKED_REASON) return "Annulé : le lien de cet email a été remplacé ou n'est plus valable."
  if (lastError === LEADER_LINK_REVOKED_REASON) return "Annulé : ce responsable de secteur a été retiré, ou son adresse a changé, depuis la mise en file."
  if (lastError === REPLACEMENT_LINK_REVOKED_REASON) return "Annulé : la personne n'accepte plus les appels aux remplaçants, ou ses liens ont été remplacés, avant le départ de cet email."
  if (lastError === REPLACEMENT_CALL_OVER_REASON) return "Annulé : la place n'était plus à pourvoir, ou la personne n'était plus concernée, avant le départ de cet email."
  if (lastError === AVAILABILITY_LINK_REVOKED_REASON) return "Annulé : le lien de disponibilités de cet email a été remplacé, ou la collecte arrêtée, depuis la mise en file."
  if (lastError === "limit:recipient_per_hour") return "Annulé : trop de demandes pour cette adresse en une heure."
  if (lastError === ORG_INACTIVE_REASON) return "Annulé : organisation désactivée, jamais envoyé."
  if (lastError === ORG_PENDING_REASON) return "Annulé : espace en attente de validation, les emails ne partent qu'à ses organisateurs."
  const decoded = decodeOutcomeReason(lastError)
  if (decoded) return sentenceFor(decoded)
  return "Échec technique de l'envoi (détail non disponible)."
}

export const KIND_LABELS: Record<NotificationKind, string> = {
  registration_confirmation: "Confirmation d'inscription",
  signup_email_confirmation: "Confirmation de l'adresse avant l'inscription",
  member_invite: "Invitation d'un membre",
  reminder_j2: "Rappel J-2",
  reminder_j1: "Rappel J-1",
  reminder_dd: "Rappel du jour",
  reminder_rule: "Rappel personnalisé",
  manual_reminder: "Rappel envoyé par un organisateur",
  shift_modified: "Créneau modifié",
  shift_cancelled: "Créneau annulé",
  registration_cancelled: "Désistement : notification aux organisateurs",
  admin_notification: "Notification à l'équipe",
  admin_invite: "Invitation d'un organisateur",
  admin_welcome: "Bienvenue organisateur",
  front_desk_invite: "Invitation à un accès accueil",
  password_reset: "Réinitialisation du mot de passe",
  waitlist_confirmation: "Liste d'attente : confirmation",
  waitlist_offered: "Liste d'attente : place proposée",
  sector_leader_invite: "Lien de responsable de secteur",
  sector_leader_new_signup: "Responsable : nouvelle inscription",
  sector_leader_withdrawal: "Responsable : désistement",
  product_update: "Nouveautés du produit",
  registration_link_resend: "Renvoi du lien personnel",
  org_personal_link: "Lien personnel pour toutes les inscriptions de l'organisation",
  org_personal_link_renewed: "Renouvellement du lien personnel de l'organisation",
  targeted_message: "Message aux bénévoles",
  registration_requested: "Demande d'inscription reçue",
  registration_refused: "Demande d'inscription refusée",
  registration_removed: "Retrait d'un créneau par l'organisation",
  registration_withdrawn: "Confirmation d'un retrait fait depuis le lien personnel",
  registration_restored: "Inscription rétablie par l'organisation",
  registration_added_by_organizer: "Inscription ajoutée par l'organisation",
  release_available: "Nouvelle version disponible",
  operator_alert: "Alerte à l'opérateur",
  signup_confirmation: "Confirmation d'une demande d'espace",
  signup_account_link: "Lien pour choisir son mot de passe après une demande d'espace",
  space_approved: "Espace activé",
  addresses_to_verify_summary: "Résumé quotidien des adresses à vérifier",
  address_to_verify_alert: "Alerte : adresse refusée d'une personne attendue bientôt",
  past_event_notice: "Préavis d'anonymisation des événements de plus de 3 ans",
  org_reactivation: "Lien pour réactiver un espace désactivé faute d'activité",
  org_inactivity_notice: "« Souhaitez-vous conserver votre espace ? » et ses rappels",
  org_inactivity_deactivated: "Espace désactivé faute d'activité",
  open_shifts: "Créneaux à compléter proposés à des membres",
  replacement_call: "Appel aux remplaçants pour un créneau",
  milestone_owner_reminder: "Rappel à qui s'occupe d'un jalon",
  minimum_alert: "Créneaux sous leur minimum, aux organisateurs",
  answers_changed: "Réponses aux questions modifiées par un bénévole",
  sector_leader_answers_changed: "Réponse modifiée, aux responsables du poste de la question",
  shift_swap_applied: "Échange de créneaux effectué",
  shift_swap_ended: "Échange de créneaux non effectué",
  shift_swap_offered: "Proposition d'échange de créneaux reçue",
  shift_swap_approval_needed: "Échange de créneaux à valider, aux organisateurs",
  availability_request: "Demande de disponibilités à un membre",
  availability_changed: "Disponibilités corrigées après la publication des affectations",
  series_recap: "Nouvelles dates d'une série « Venir chaque … »",
  series_confirm: "Confirmation d'une série « Venir chaque … » demandée sans preuve de l'adresse",
  series_digest: "Récapitulatif mensuel des dates d'une série",
  absence_recorded: "Absence enregistrée par l'organisation pour un bénévole",
  series_handover_offer: "Proposition de reprendre un créneau, à la personne nommée",
  series_handover_done: "Passation d'un créneau faite, à la personne et au bénévole qui le cède",
  series_handover_pending: "Passation d'un créneau en attente de validation",
  series_handover_ended: "Passation d'un créneau annulée, refusée ou expirée",
  series_handover_approval_needed: "Passation d'un créneau à valider, aux organisateurs",
}

export function kindLabel(kind: string): string {
  return (KIND_LABELS as Record<string, string>)[kind] ?? kind
}

export type OutboxRow = {
  id: string
  status: string
  attempts: number
  nextAttemptAt: Date
  lastError: string | null
  sentAt: Date | null
  createdAt: Date
}

export type OutboxState = "pending" | "retrying" | "sent" | "failed" | "cancelled"

/**
 * Pending on first try, retrying after a failure, sent, given up after MAX_ATTEMPTS, or cancelled
 * because the organisation was deactivated (#814): never sent, never retried.
 */
export function outboxState(row: Pick<OutboxRow, "status" | "attempts">): OutboxState {
  if (row.status === "sent") return "sent"
  if (row.status === "failed") return "failed"
  if (row.status === "cancelled") return "cancelled"
  return row.attempts > 0 ? "retrying" : "pending"
}

export const STATE_LABELS: Record<OutboxState, string> = {
  pending: "En attente d'envoi",
  retrying: "Nouvel essai prévu",
  sent: "Envoyé",
  failed: "Échec définitif",
  cancelled: "Annulé",
}

export type OutboxRowView = {
  id: string
  state: OutboxState
  stateLabel: string
  kind: string
  kindLabel: string
  recipient: string
  /** « essai 2 sur 6 » while retrying, empty otherwise. */
  attemptsLabel: string
  lastError: string | null
  /** The reason explains a deliberate cancellation (#814, merge), not an error: shown neutral. */
  lastErrorIsCancellation: boolean
  createdAt: Date
  sentAt: Date | null
  nextAttemptAt: Date | null
  canRetry: boolean
}

export function recipientLabel(r: NotificationPayload["recipient"] | undefined): string {
  if (!r) return "—"
  const email = r.email?.trim()
  const name = r.name?.trim()
  if (name && email) return `${name} <${email}>`
  return email || name || r.phone?.trim() || "—"
}

export function outboxRowView(row: OutboxRow, payload: Pick<NotificationPayload, "kind" | "recipient"> | null): OutboxRowView {
  const state = outboxState(row)
  return {
    id: row.id,
    state,
    stateLabel: STATE_LABELS[state],
    kind: payload?.kind ?? "?",
    kindLabel: payload ? kindLabel(payload.kind) : "Contenu illisible",
    recipient: recipientLabel(payload?.recipient),
    attemptsLabel: state === "retrying" ? `essai ${row.attempts + 1} sur ${MAX_ATTEMPTS}` : "",
    lastError: outboxErrorSentence(row.lastError),
    lastErrorIsCancellation: state === "cancelled",
    createdAt: row.createdAt,
    sentAt: row.sentAt,
    nextAttemptAt: state === "pending" || state === "retrying" ? row.nextAttemptAt : null,
    // Only a real failure is retryable. A cancelled row (#814, #815: deactivated organisation,
    // deleted member, absorbed record) never is: retrying would email someone who must not get it.
    // The reason check covers a row written as « failed » before the « cancelled » state (#815).
    canRetry: state === "failed" && row.lastError !== MERGED_MEMBER_CANCEL_REASON && row.lastError !== MEMBER_DELETED_CANCEL_REASON,
  }
}

export type OutboxCounts = Record<OutboxState, number>

export function outboxCounts(rows: { state: OutboxState }[]): OutboxCounts {
  const c: OutboxCounts = { pending: 0, retrying: 0, sent: 0, failed: 0, cancelled: 0 }
  for (const r of rows) c[r.state]++
  return c
}

/** One sentence for the top of the page. */
export function outboxHeadline(c: OutboxCounts): string {
  if (c.failed > 0) return `${c.failed} email${c.failed > 1 ? "s" : ""} en échec définitif : à renvoyer ou à vérifier.`
  const waiting = c.pending + c.retrying
  if (waiting > 0) return `${waiting} email${waiting > 1 ? "s" : ""} en cours d'envoi.`
  // Never « tous partis » while the list shows emails that never left (#814).
  if (c.cancelled > 0) {
    const s = c.cancelled > 1 ? "s" : ""
    return `${c.cancelled} email${s} annulé${s} (organisation désactivée), jamais envoyé${s}${c.sent > 0 ? " ; les autres sont partis" : ""}.`
  }
  return "Tous les emails récents sont partis."
}
