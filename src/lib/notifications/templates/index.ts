// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Templates for every notification kind. Plain-text + HTML.
 *
 * One file per family (registration, invitations, reminders, waitlist, sector leaders,
 * administration); `render()` picks the template of a kind.
 */

import { inLanguage } from "@/i18n/language-scope"
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locales"
import type { NotificationPayload } from "../types"
import { saySpokenFields } from "../spoken-fields"
import { withOrgLogo, type RenderedEmail } from "./shared"
import { emailLogoHtml, type OrgLogo } from "../../org-logo"
import { renderConfirmation, renderRegistrationRequested, renderRegistrationRefused, renderShiftModified, renderShiftCancelled, renderRegistrationLinkResend, renderRegistrationRemoved, renderRegistrationWithdrawn, renderRegistrationRestored, renderRegistrationAddedByOrganizer, renderSignupEmailConfirmation } from "./registration"
import { renderOrgPersonalLink, renderOrgPersonalLinkRenewed } from "./org-link"
import { renderAdminInvite, renderFrontDeskInvite } from "./invitations"
import { renderMemberInvite } from "./member-invite"
import { renderReminderJ2, renderReminderJ1, renderReminderDd, renderReminderRule, renderManualReminder } from "./reminders"
import { renderTargetedMessage } from "./targeted-message"
import { renderWaitlistConfirmation } from "./waitlist"
import { renderWaitlistOffered } from "./waitlist-offer"
import { renderSectorLeaderInvite, renderSectorLeaderNewSignup } from "./sector-leaders"
import { renderReplacementCall } from "./replacement-call"
import { renderOpenShifts } from "./open-shifts"
import { renderAdminNotification, renderPasswordReset, renderAdminWelcome, renderProductUpdate, renderReleaseAvailable, renderAddressesToVerifySummary, renderAddressToVerifyAlert, renderPastEventNotice, renderOperatorAlert, renderSignupConfirmation, renderSignupAccountLink, renderSpaceApproved, renderOrgReactivation, renderOrgInactivityNotice, renderOrgInactivityDeactivated, renderMilestoneOwnerReminder } from "./administration"
import { renderMinimumAlert } from "./minimum-alert"
import { renderSectorLeaderWithdrawalDigest, renderWithdrawalAdminDigest } from "./withdrawal-digest"
import { renderAnswersChanged, renderSectorLeaderAnswersChanged } from "./answers-changed"
import { renderAvailabilityRequest } from "./availability"
import { renderAvailabilityChanged } from "./availability-changed"
import { renderSeriesHandoverApprovalNeeded, renderSeriesHandoverDone, renderSeriesHandoverEnded, renderSeriesHandoverOffer, renderSeriesHandoverPending } from "./series-handover"
import { renderAbsenceRecorded } from "./absence"
import { renderSeriesConfirm, renderSeriesDigest, renderSeriesRecap } from "./series"
import { renderShiftSwapApplied, renderShiftSwapEnded, renderShiftSwapOffered } from "./shift-swaps"
import { renderShiftSwapApprovalNeeded } from "./shift-swap-approval"

export type { RenderedEmail } from "./shared"

/** The organization an email is sent for (#300): its logo at the top of the email, if it has one. */
export type EmailBrand = { organizationName: string; logo: OrgLogo | null; baseUrl: string }

export function render(payload: NotificationPayload, brand?: EmailBrand | null): RenderedEmail {
  const locale = isLocale(payload.locale) ? payload.locale : DEFAULT_LOCALE
  // Everything the template calls writes in this language, whoever asked for the email (#1981).
  const email = inLanguage(locale, () => renderKind({ ...payload, locale, data: saySpokenFields(payload.data) }))
  if (!brand?.logo) return email
  return { ...email, html: withOrgLogo(email.html, emailLogoHtml(brand.logo, brand.baseUrl, brand.organizationName)) }
}

function renderKind(payload: NotificationPayload): RenderedEmail {
  switch (payload.kind) {
    case "registration_confirmation":
      return renderConfirmation(payload)
    case "signup_email_confirmation":
      return renderSignupEmailConfirmation(payload)
    case "member_invite":
      return renderMemberInvite(payload)
    case "reminder_j2":
      return renderReminderJ2(payload)
    case "reminder_j1":
      return renderReminderJ1(payload)
    case "reminder_dd":
      return renderReminderDd(payload)
    case "reminder_rule":
      return renderReminderRule(payload)
    case "manual_reminder":
      return renderManualReminder(payload)
    case "shift_modified":
      return renderShiftModified(payload)
    case "shift_cancelled":
      return renderShiftCancelled(payload)
    case "registration_cancelled":
      return renderWithdrawalAdminDigest(payload)
    case "admin_notification":
      return renderAdminNotification(payload)
    case "admin_invite":
      return renderAdminInvite(payload)
    case "front_desk_invite":
      return renderFrontDeskInvite(payload)
    case "admin_welcome":
      return renderAdminWelcome(payload)
    case "password_reset":
      return renderPasswordReset(payload)
    case "waitlist_confirmation":
      return renderWaitlistConfirmation(payload)
    case "absence_recorded":
      return renderAbsenceRecorded(payload)
    case "series_handover_offer":
      return renderSeriesHandoverOffer(payload)
    case "series_handover_done":
      return renderSeriesHandoverDone(payload)
    case "series_handover_pending":
      return renderSeriesHandoverPending(payload)
    case "series_handover_ended":
      return renderSeriesHandoverEnded(payload)
    case "series_handover_approval_needed":
      return renderSeriesHandoverApprovalNeeded(payload)
    case "series_recap":
      return renderSeriesRecap(payload)
    case "series_confirm":
      return renderSeriesConfirm(payload)
    case "series_digest":
      return renderSeriesDigest(payload)
    case "waitlist_offered":
      return renderWaitlistOffered(payload)
    case "sector_leader_invite":
      return renderSectorLeaderInvite(payload)
    case "sector_leader_new_signup":
      return renderSectorLeaderNewSignup(payload)
    case "sector_leader_withdrawal":
      return renderSectorLeaderWithdrawalDigest(payload)
    case "product_update":
      return renderProductUpdate(payload)
    case "operator_alert":
      return renderOperatorAlert(payload)
    case "signup_confirmation":
      return renderSignupConfirmation(payload)
    case "signup_account_link":
      return renderSignupAccountLink(payload)
    case "space_approved":
      return renderSpaceApproved(payload)
    case "registration_link_resend":
      return renderRegistrationLinkResend(payload)
    case "org_personal_link":
      return renderOrgPersonalLink(payload)
    case "org_personal_link_renewed":
      return renderOrgPersonalLinkRenewed(payload)
    case "targeted_message":
      return renderTargetedMessage(payload)
    case "registration_requested":
      return renderRegistrationRequested(payload)
    case "registration_refused":
      return renderRegistrationRefused(payload)
    case "registration_withdrawn":
      return renderRegistrationWithdrawn(payload)
    case "registration_restored":
      return renderRegistrationRestored(payload)
    case "registration_added_by_organizer":
      return renderRegistrationAddedByOrganizer(payload)
    case "registration_removed":
      return renderRegistrationRemoved(payload)
    case "release_available":
      return renderReleaseAvailable(payload)
    case "addresses_to_verify_summary":
      return renderAddressesToVerifySummary(payload)
    case "address_to_verify_alert":
      return renderAddressToVerifyAlert(payload)
    case "past_event_notice":
      return renderPastEventNotice(payload)
    case "org_reactivation":
      return renderOrgReactivation(payload)
    case "org_inactivity_notice":
      return renderOrgInactivityNotice(payload)
    case "org_inactivity_deactivated":
      return renderOrgInactivityDeactivated(payload)
    case "replacement_call":
      return renderReplacementCall(payload)
    case "open_shifts":
      return renderOpenShifts(payload)
    case "milestone_owner_reminder":
      return renderMilestoneOwnerReminder(payload)
    case "minimum_alert":
      return renderMinimumAlert(payload)
    case "answers_changed":
      return renderAnswersChanged(payload)
    case "sector_leader_answers_changed":
      return renderSectorLeaderAnswersChanged(payload)
    case "shift_swap_applied":
      return renderShiftSwapApplied(payload)
    case "shift_swap_ended":
      return renderShiftSwapEnded(payload)
    case "shift_swap_offered":
      return renderShiftSwapOffered(payload)
    case "availability_request":
      return renderAvailabilityRequest(payload)
    case "availability_changed":
      return renderAvailabilityChanged(payload)
    case "shift_swap_approval_needed":
      return renderShiftSwapApprovalNeeded(payload)
  }
}
