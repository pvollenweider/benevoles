// SPDX-FileCopyrightText: 2026 Philippe Vollenweider
// SPDX-License-Identifier: AGPL-3.0-only

import type { Changes } from "../../changes"
import type { emailsViews as frenchViews } from "../emails"
import allEmailsActivity from "../../../../messages/en/activity/emails/emails.json"
import invitationEmailsActivity from "../../../../messages/en/activity/emails/invitation-emails.json"
import registrationEmailsActivity from "../../../../messages/en/activity/emails/registration-emails.json"
import reminderEmailsActivity from "../../../../messages/en/activity/emails/reminder-emails.json"
import seriesEmailsActivity from "../../../../messages/en/activity/emails/series-emails.json"
import volunteerEmailsActivity from "../../../../messages/en/activity/emails/volunteer-emails.json"
import emails from "../../../../messages/en/emails/emails.json"
import invitationEmails from "../../../../messages/en/emails/invitation-emails.json"
import registrationEmails from "../../../../messages/en/emails/registration-emails.json"
import reminderEmails from "../../../../messages/en/emails/reminder-emails.json"
import seriesEmails from "../../../../messages/en/emails/series-emails.json"
import volunteerEmails from "../../../../messages/en/emails/volunteer-emails.json"

/** The views of messages/en/emails/, one file each: the emails to the people who sign up. */
export const emailsViews: typeof frenchViews = {
  emails,
  invitationEmails,
  registrationEmails,
  reminderEmails,
  seriesEmails,
  volunteerEmails,
}

/** What differs for an « Activité »: messages/en/activity/emails/. English has more of them than French: a class has « sessions », not « shifts ». */
export const emailsActivity: Changes<typeof frenchViews> = {
  emails: allEmailsActivity,
  invitationEmails: invitationEmailsActivity,
  registrationEmails: registrationEmailsActivity,
  reminderEmails: reminderEmailsActivity,
  seriesEmails: seriesEmailsActivity,
  volunteerEmails: volunteerEmailsActivity,
}
