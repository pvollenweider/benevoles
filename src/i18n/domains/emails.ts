// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import invitationEmailsActivity from "../../../messages/fr/activity/emails/invitation-emails.json"
import registrationEmailsActivity from "../../../messages/fr/activity/emails/registration-emails.json"
import reminderEmailsActivity from "../../../messages/fr/activity/emails/reminder-emails.json"
import emails from "../../../messages/fr/emails/emails.json"
import invitationEmails from "../../../messages/fr/emails/invitation-emails.json"
import registrationEmails from "../../../messages/fr/emails/registration-emails.json"
import reminderEmails from "../../../messages/fr/emails/reminder-emails.json"
import seriesEmails from "../../../messages/fr/emails/series-emails.json"
import volunteerEmails from "../../../messages/fr/emails/volunteer-emails.json"

/** The views of messages/fr/emails/, one file each: the emails to the people who sign up. */
export const emailsViews = {
  emails,
  invitationEmails,
  registrationEmails,
  reminderEmails,
  seriesEmails,
  volunteerEmails,
}

/** What differs for an « Activité »: messages/fr/activity/emails/, one file per view with such texts. */
export const emailsActivity = {
  invitationEmails: invitationEmailsActivity,
  registrationEmails: registrationEmailsActivity,
  reminderEmails: reminderEmailsActivity,
}
