// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { useTranslations } from "next-intl"
import { dayLabel, spokenShiftName, spokenTimeRange, type TimeTexts } from "./spoken-time"

/**
 * What a sensitive action is about to do, in plain words, before the admin confirms (#379): how
 * many people, which emails will go out, what happens next, and that the action is logged. Pure;
 * the confirmation modal renders the lines and the log link is built from the action's start.
 * Each function takes the texts of its area's confirmations (messages/fr/<area>/…-confirmations.json).
 */

type Texts<View extends "eventConfirmations" | "memberConfirmations" | "operatorConfirmations" | "planningConfirmations" | "registrationConfirmations"> = ReturnType<typeof useTranslations<View>>

export type ActionRecap = {
  title: string
  /** The recap's bullet list (after the groups, when there are any). */
  lines: string[]
  confirmLabel: string
  danger: boolean
  /** The safe button's label, « Annuler » by default (e.g. « Revenir aux postes » for a discard). */
  cancelLabel?: string
  /**
   * Optional, for a longer recap (#516): the one sentence that matters most (e.g. irreversible),
   * shown first, then a warning shown in a box with a visible « Attention : », then headed lists
   * (« Effacé : », « Conservé : »), one item each. When `lead` or `warning` is set, they alone
   * describe the dialog (aria-describedby), not the whole recap.
   */
  lead?: string
  warning?: string
  groups?: { heading: string; items: string[] }[]
}

/**
 * What « Retirer de leur créneau » does with a selection (#703): only confirmed registrations are
 * cancelled (the bulk route skips the others), and each person removed with an email address gets
 * one email, however many of their rows are selected. Counted from the rows on screen.
 */
export function bulkCancelCounts(selected: { status: string; volunteer: { id: string; email: string | null } }[]) {
  // A provisional place waiting for its email confirmation (#1253) is removed like a registration,
  // but nobody is emailed: the person confirmed nothing yet.
  const cancellable = selected.filter((r) => r.status === "active" || r.status === "unconfirmed")
  const active = selected.filter((r) => r.status === "active")
  const pendingConfirmation = selected.filter((r) => r.status === "unconfirmed")
  const people = new Set(cancellable.map((r) => r.volunteer.id))
  const withEmail = new Set(active.filter((r) => r.volunteer.email).map((r) => r.volunteer.id))
  return {
    registrations: cancellable.length,
    people: people.size,
    withEmail: withEmail.size,
    notConfirmed: selected.length - cancellable.length,
    pendingConfirmation: pendingConfirmation.length,
  }
}

export function bulkCancelRecap(t: Texts<"registrationConfirmations">, i: { registrations: number; people: number; withEmail: number; notConfirmed?: number; pendingConfirmation?: number; waitlisted: number }): ActionRecap {
  const withoutEmail = i.people - i.withEmail - (i.pendingConfirmation ?? 0)
  return {
    title: t("bulkCancel.title", { count: i.people }),
    lines: [
      t("bulkCancel.cancelled", { count: i.registrations }),
      i.withEmail > 0 ? t("bulkCancel.emails", { count: i.withEmail }) : t("bulkCancel.noEmails"),
      ...(i.withEmail > 0 && withoutEmail > 0 ? [t("bulkCancel.withoutAddress", { count: withoutEmail })] : []),
      ...((i.pendingConfirmation ?? 0) > 0 ? [t("bulkCancel.unconfirmed", { count: i.pendingConfirmation! })] : []),
      ...(i.notConfirmed ? [t("bulkCancel.kept", { count: i.notConfirmed })] : []),
      i.waitlisted > 0 ? t("bulkCancel.waitlist", { count: i.waitlisted }) : t("bulkCancel.noWaitlist"),
      t("logged"),
      t("bulkCancel.undo"),
    ],
    confirmLabel: t("bulkCancel.confirm"),
    danger: true,
  }
}

export function bulkLeaderRecap(t: Texts<"registrationConfirmations">, i: { people: number; withoutEmail: number }): ActionRecap {
  return {
    title: t("bulkLeader.title", { count: i.people }),
    lines: [
      t("bulkLeader.named", { count: i.people }),
      t("bulkLeader.emails", { count: i.people }),
      ...(i.withoutEmail > 0 ? [t("bulkLeader.skipped", { count: i.withoutEmail })] : []),
      t("logged"),
    ],
    confirmLabel: t("bulkLeader.confirm"),
    danger: false,
  }
}

export function bulkResendRecap(t: Texts<"registrationConfirmations">, i: { people: number }): ActionRecap {
  return {
    title: t("bulkResend.title", { count: i.people }),
    lines: [t("bulkResend.emails", { count: i.people }), t("bulkResend.nothingElse"), t("logged")],
    confirmLabel: t("bulkResend.confirm"),
    danger: false,
  }
}

export function remindInvitedRecap(t: Texts<"registrationConfirmations">, i: { people: number; declined?: number; recent?: number }): ActionRecap {
  return {
    title: t("remind.title", { count: i.people }),
    lines: [
      // Through the outbox (#1105): a long list leaves in waves, never claimed as already sent.
      t("remind.emails", { count: i.people }),
      t("remind.registered"),
      ...(i.declined ? [t("remind.declined", { count: i.declined })] : []),
      ...(i.recent ? [t("remind.recent", { count: i.recent })] : []),
      t("logged"),
    ],
    confirmLabel: t("remind.confirm"),
    danger: false,
  }
}

export function deactivateMemberRecap(t: Texts<"memberConfirmations">, name: string): ActionRecap {
  return {
    title: t("deactivateMember.title", { name }),
    lines: [t("deactivateMember.kept"), t("deactivateMember.undo"), t("loggedOrg")],
    confirmLabel: t("deactivateMember.confirm"),
    danger: true,
  }
}

/** Permanent deletion (#667, owner decision): only ever offered for an inactive member with no
 * registration at all, so there is nothing to cancel or notify, only what cascades with it. */
export function deleteMemberRecap(t: Texts<"memberConfirmations">, name: string): ActionRecap {
  return {
    title: t("deleteMember.title", { name }),
    lines: [t("deleteMember.final"), t("deleteMember.gone"), t("noEmail"), t("loggedOrg")],
    confirmLabel: t("deleteMember.confirm"),
    danger: true,
  }
}

/**
 * Bulk deactivation of a selection (#1307): reversible, so not a danger dialog — the refund is
 * said in words (« vous pourrez les réactiver en affichant les inactifs »).
 */
export function bulkDeactivateMembersRecap(t: Texts<"memberConfirmations">, count: number): ActionRecap {
  return {
    title: t("deactivateMembers.title", { count }),
    lead: t("deactivateMembers.lead", { count }),
    lines: [t("deactivateMembers.kept", { count }), t("deactivateMembers.undo", { count }), t("loggedOrg")],
    confirmLabel: t("deactivateMembers.confirm"),
    danger: false,
  }
}

/**
 * Permanent deletion of a selection (#1305): the count is known from the list, and the two
 * exclusions the action applies are said before it runs — an explicit confirmation replaces the
 * deactivation step of the single-member action.
 */
/**
 * `withRegistrations`: how many selected members have registrations, when the list knows it
 * (#1307). The lead then says how many records will really go, instead of announcing the whole
 * selection as deleted when some (or all) of it will be kept.
 */
function bulkDeleteLead(t: Texts<"memberConfirmations">, count: number, withRegistrations: number | null): string {
  if (withRegistrations === null || withRegistrations <= 0) return t("deleteMembers.all", { count })
  const kept = Math.min(withRegistrations, count)
  return count === kept ? t("deleteMembers.none", { count }) : t("deleteMembers.some", { goes: count - kept, stays: kept })
}

export function bulkDeleteMembersRecap(t: Texts<"memberConfirmations">, count: number, withRegistrations: number | null = null): ActionRecap {
  return {
    title: t("deleteMembers.title", { count }),
    lead: bulkDeleteLead(t, count, withRegistrations),
    lines: [t("deleteMembers.final"), t("deleteMembers.withRegistrations"), t("deleteMembers.gone"), t("noEmail"), t("loggedOrg")],
    confirmLabel: t("deleteMembers.confirm"),
    danger: true,
  }
}

/**
 * "Samedi 4 juillet, de 18h à 23h": the moment of a shift, for a recap shown on screen, in words
 * (#587; an en dash between two hours is read « tiret »). Times are stored "HH:MM".
 */
export function shiftWhen(t: TimeTexts, date: string, startTime: string, endTime: string): string {
  return `${dayLabel(date)}, ${spokenTimeRange(t, startTime, endTime)}`
}

// Kept exported from here for existing callers; it lives in spoken-time.ts.
export { dayLabel }

export function deleteShiftRecap(t: Texts<"planningConfirmations">, i: { name: string; when: string; registered: number }): ActionRecap {
  return {
    title: t("deleteShift.title", { name: i.name }),
    lines: [t("when", { when: i.when }), i.registered > 0 ? t("registeredTold", { count: i.registered }) : t("nobody"), t("lastShift"), t("logged")],
    confirmLabel: t("deleteShift.confirm"),
    danger: true,
  }
}

/**
 * Cancelling a shift by its status (AUTHZ-15): how many people are registered and whether they are
 * emailed; « Ne pas prévenir les inscrits » (a test shift, people already told by phone) changes
 * the lead sentence. The registrations and pending requests are cancelled, as with « Supprimer ».
 */
export function cancelShiftRecap(t: Texts<"planningConfirmations">, i: { name: string; when: string; registered: number; notify: boolean }): ActionRecap {
  const count = i.registered
  return {
    title: t("cancelShift.title", { name: i.name }),
    lead: i.notify ? t("cancelShift.leadTold", { count }) : t("cancelShift.leadSilent", { count }),
    lines: [t("when", { when: i.when }), t("cancelShift.cancelled", { count }), t("lastShift"), t("logged")],
    confirmLabel: i.notify ? t("cancelShift.confirm") : t("cancelShift.confirmSilent"),
    cancelLabel: t("cancelShift.keep"),
    danger: true,
  }
}

type RecapShift = { roleName: string; label?: string | null; date: string; startTime: string; endTime: string; registrationCount: number }

/**
 * What deleting one shift does, before the confirmation (#379), for the list and the timeline
 * alike (#587): « Bar, Soir » and « Samedi 4 juillet, de 10h30 à 12h15 », from the stored times
 * (the timeline used to pass « 10h30 », whose minutes were lost).
 */
export function deleteShiftRecapFor(t: Texts<"planningConfirmations">, tTime: TimeTexts, s: RecapShift): ActionRecap {
  return deleteShiftRecap(t, { name: spokenShiftName(s), when: shiftWhen(tTime, s.date, s.startTime, s.endTime), registered: s.registrationCount })
}

/** The status « Créneau annulé » chosen on a shift with people registered (AUTHZ-15). */
export function cancelShiftRecapFor(t: Texts<"planningConfirmations">, tTime: TimeTexts, s: RecapShift, notify: boolean): ActionRecap {
  return cancelShiftRecap(t, { name: spokenShiftName(s), when: shiftWhen(tTime, s.date, s.startTime, s.endTime), registered: s.registrationCount, notify })
}

export function removeLeaderRecap(t: Texts<"planningConfirmations">, name: string, role: string, kind?: "sector"): ActionRecap {
  return {
    title: kind === "sector" ? t("removeLeader.titleSector", { name, role }) : t("removeLeader.title", { name, role }),
    lines: [t("removeLeader.link"), kind === "sector" ? t("removeLeader.tagSector") : t("removeLeader.tag"), t("logged")],
    confirmLabel: t("removeLeader.confirm"),
    danger: true,
  }
}

export function deleteRoleRecap(t: Texts<"planningConfirmations">, i: { role: string; shifts: number; registered: number }): ActionRecap {
  return {
    title: t("deletePoste.title", { role: i.role }),
    lines: [t("deletePoste.shifts", { count: i.shifts }), i.registered > 0 ? t("registeredTold", { count: i.registered }) : t("nobody"), t("deletePoste.lastShifts"), t("logged")],
    confirmLabel: t("deletePoste.confirm"),
    danger: true,
  }
}

/**
 * « Fermer » in « Gérer les postes » with a poste order not saved: closing loses it. The safe
 * button goes back to the panel, where « Enregistrer l'ordre » is.
 */
export function unsavedRoleOrderRecap(t: Texts<"planningConfirmations">): ActionRecap {
  return {
    title: t("posteOrder.title"),
    lead: t("posteOrder.lead"),
    lines: [],
    confirmLabel: t("posteOrder.confirm"),
    cancelLabel: t("posteOrder.cancel"),
    danger: false,
  }
}

export function deleteMilestoneRecap(t: Texts<"eventConfirmations">, title: string): ActionRecap {
  return {
    title: t("deleteMilestone.title", { title }),
    lines: [t("deleteMilestone.gone"), t("logged")],
    confirmLabel: t("deleteMilestone.confirm"),
    danger: true,
  }
}

/** Deleting a share link per group (#947): the registrations it brought stay. */
export function deleteGroupLinkRecap(t: Texts<"eventConfirmations">, name: string, registrations: number): ActionRecap {
  return {
    title: t("deleteGroupLink.title", { name }),
    lines: [
      t("deleteGroupLink.opens"),
      registrations > 0 ? t("deleteGroupLink.registrations", { count: registrations }) : t("deleteGroupLink.noRegistration"),
      t("noEmail"),
      t("logged"),
    ],
    confirmLabel: t("deleteGroupLink.confirm"),
    danger: true,
  }
}

export function deletePageRecap(t: Texts<"eventConfirmations">, title: string): ActionRecap {
  return {
    title: t("deletePage.title", { title }),
    lines: [t("deletePage.gone"), t("noEmail"), t("logged")],
    confirmLabel: t("deletePage.confirm"),
    danger: true,
  }
}

export function toggleOrgRecap(t: Texts<"operatorConfirmations">, name: string, active: boolean): ActionRecap {
  return active
    ? {
        title: t("deactivate.title", { name }),
        lines: [t("closed"), t("deactivate.emails"), t("deactivate.kept"), t("noEmail")],
        confirmLabel: t("deactivate.confirm"),
        danger: true,
      }
    : {
        title: t("reactivate.title", { name }),
        lines: [t("reactivate.open"), t("noEmail")],
        confirmLabel: t("reactivate.confirm"),
        danger: false,
      }
}

/** Suspension for abuse (#810): distinct from a deactivation, see src/lib/org-suspension.ts. */
export function suspendOrgRecap(t: Texts<"operatorConfirmations">, name: string): ActionRecap {
  return {
    title: t("suspend.title", { name }),
    lines: [t("closed"), t("suspend.emails"), t("suspend.kept"), t("suspend.lift"), t("noEmail")],
    confirmLabel: t("suspend.confirm"),
    danger: true,
  }
}

export function liftSuspensionRecap(t: Texts<"operatorConfirmations">, name: string): ActionRecap {
  return {
    title: t("liftSuspension.title", { name }),
    lines: [t("liftSuspension.inactive"), t("liftSuspension.erased"), t("noEmail")],
    confirmLabel: t("liftSuspension.confirm"),
    danger: false,
  }
}

/** Validation of a space awaiting it (#810): both grants at once. */
export function approveOrgRecap(t: Texts<"operatorConfirmations">, name: string): ActionRecap {
  return {
    title: t("approve.title", { name }),
    lines: [t("approve.publish"), t("approve.write"), t("approve.email")],
    confirmLabel: t("approve.confirm"),
    danger: false,
  }
}

/** Refusal of a space awaiting validation (#810): deleted with its accounts, nothing sent. */
export function refuseOrgRecap(t: Texts<"operatorConfirmations">, name: string): ActionRecap {
  return {
    title: t("refuse.title", { name }),
    lines: [t("refuse.gone"), t("noEmail")],
    confirmLabel: t("refuse.confirm"),
    danger: true,
  }
}

export function deleteOrgRecap(t: Texts<"operatorConfirmations">, i: { name: string; events: number; volunteers: number; admins: number }): ActionRecap {
  const { name, ...counts } = i
  return {
    title: t("delete.title", { name }),
    lines: [t("delete.gone", counts), t("delete.final"), t("noEmail")],
    confirmLabel: t("delete.confirm"),
    danger: true,
  }
}

export function broadcastRecap(t: Texts<"operatorConfirmations">, recipients: number): ActionRecap {
  return {
    title: t("broadcast.title", { count: recipients }),
    lines: [t("broadcast.now"), t("broadcast.history")],
    confirmLabel: t("broadcast.confirm"),
    danger: false,
  }
}

/** Replacing a product update draft by a version's changelog (#762): nothing is sent, the draft is overwritten. */
export function prefillRecap(t: Texts<"operatorConfirmations">, version: string): ActionRecap {
  return {
    title: t("prefill.title", { version }),
    lines: [t("prefill.replaced")],
    confirmLabel: t("prefill.confirm"),
    danger: false,
  }
}

/** Whether prefilling would overwrite something typed: blank fields (spaces only) are replaced without asking. */
export function prefillNeedsConfirmation(subject: string, content: string): boolean {
  return subject.trim() !== "" || content.trim() !== ""
}

/** Link to the event log filtered from the day the action ran (the log's filter is a date), so its entries are on the first page. */
export function logLinkFor(eventId: string, startedAt: Date, timeZone?: string): string {
  const since = startedAt.toLocaleDateString("sv-SE", timeZone ? { timeZone } : undefined)
  return `/admin/events/${eventId}/log?since=${since}`
}

/** Accepting a request on a « Sur validation » shift (#484). */
export function acceptRequestRecap(t: Texts<"registrationConfirmations">, i: { name: string; shift: string; hasEmail: boolean }): ActionRecap {
  return {
    title: t("acceptRequest.title", { name: i.name }),
    lines: [t("acceptRequest.becomes", { name: i.name, shift: i.shift }), i.hasEmail ? t("acceptRequest.email") : t("noAddress"), t("logged")],
    confirmLabel: t("acceptRequest.confirm"),
    danger: false,
  }
}

/** Refusing a request (#484): the spot is freed; the email gives no reason unless one is written. */
export function refuseRequestRecap(t: Texts<"registrationConfirmations">, i: { name: string; shift: string; hasEmail: boolean; waitlist: boolean }): ActionRecap {
  return {
    title: t("refuseRequest.title", { name: i.name }),
    lines: [
      t("refuseRequest.refused", { shift: i.shift }),
      i.hasEmail ? t("refuseRequest.email") : t("noAddress"),
      ...(i.waitlist ? [t("refuseRequest.waitlist")] : []),
      t("logged"),
    ],
    confirmLabel: t("refuseRequest.confirm"),
    danger: true,
  }
}

/** Removing the organization's logo (#300): where it disappears, and that a new one can be sent. */
export function removeLogoRecap(t: Texts<"eventConfirmations">): ActionRecap {
  return {
    title: t("removeLogo.title"),
    lines: [t("removeLogo.gone"), t("removeLogo.sent"), t("removeLogo.again"), t("loggedOrg")],
    confirmLabel: t("removeLogo.confirm"),
    danger: true,
  }
}

/** « Rétablir » a cancelled place or request (#809). */
export function restoreRecap(t: Texts<"registrationConfirmations">, i: { name: string; shift: string; hasEmail: boolean; previousStatus: "active" | "requested" }): ActionRecap {
  const who = { name: i.name, shift: i.shift }
  return {
    title: t("restore.title", { name: i.name }),
    lines: [i.previousStatus === "requested" ? t("restore.request", who) : t("restore.place", who), i.hasEmail ? t("restore.email") : t("noAddress"), t("logged")],
    confirmLabel: t("restore.confirm"),
    danger: false,
  }
}

/** Archiving a sector that still groups postes (#1147): they move to « Autres postes ». */
export function archiveSectorRecap(t: Texts<"planningConfirmations">, name: string, postes: number): ActionRecap {
  return {
    title: t("archiveSector.title", { name }),
    lines: [t("archiveSector.postes", { count: postes }), t("archiveSector.undo"), t("archiveSector.unseen"), t("logged")],
    confirmLabel: t("archiveSector.confirm"),
    danger: false,
  }
}
